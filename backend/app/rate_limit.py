import ipaddress
import threading
import time
from collections import deque
from fastapi import HTTPException, Request

MAX_KEYS = 20_000


class RateLimiter:
    def __init__(self):
        self._lock = threading.Lock()
        self._hits: dict[tuple, tuple[deque, int]] = {}

    def _recent(self, key: tuple, window: int, now: float) -> deque:
        hits, _ = self._hits.get(key, (deque(), window))
        while hits and now - hits[0] >= window:
            hits.popleft()
        return hits

    def _prune(self, now: float) -> None:
        for key, (hits, window) in list(self._hits.items()):
            if not hits or now - hits[-1] >= window:
                del self._hits[key]
        for key in list(self._hits)[: max(0, len(self._hits) - MAX_KEYS)]:
            del self._hits[key]

    def wait(self, *rules: tuple[tuple, int, int]) -> int:
        now = time.monotonic()
        with self._lock:
            waits = [0]
            for key, limit, window in rules:
                hits = self._recent(key, window, now)
                if len(hits) >= limit:
                    waits.append(int(window - (now - hits[-limit])) + 1)
            return max(waits)

    def record(self, *rules: tuple[tuple, int, int]) -> None:
        now = time.monotonic()
        with self._lock:
            if len(self._hits) >= MAX_KEYS:
                self._prune(now)
            for key, _, window in rules:
                hits = self._recent(key, window, now)
                hits.append(now)
                self._hits[key] = (hits, window)

    def take(self, *rules: tuple[tuple, int, int]) -> int:
        blocked = self.wait(*rules)
        if not blocked:
            self.record(*rules)
        return blocked

    def clear(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = RateLimiter()


def _network(value: str | None) -> str | None:
    try:
        address = ipaddress.ip_address((value or "").strip())
    except ValueError:
        return None
    if address.version == 6:
        return str(ipaddress.ip_network(f"{address}/64", strict=False))
    return str(address)


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0]
    return _network(forwarded) or peer_ip(request)


def peer_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def request_rules(request: Request) -> list[tuple[tuple, int, int]]:
    path = request.url.path
    client, peer = client_ip(request), peer_ip(request)
    rules = [(("all", client), 100, 60), (("all-peer", peer), 1200, 60)]
    if "/auth/" in path or ("/public/" in path and request.method != "GET"):
        rules += [
            (("sensitive", client), 10, 60),
            (("sensitive-hour", client), 60, 3600),
            (("sensitive-peer", peer), 120, 60),
        ]
    elif "/public/bookings/" in path:
        rules += [(("lookup", client), 30, 60), (("lookup-peer", peer), 300, 60)]
    elif "/admin/" in path or "/internal/" in path:
        rules.append((("admin", client), 60, 60))
    return rules


def _refuse(seconds: int, message: str) -> None:
    raise HTTPException(429, message, headers={"Retry-After": str(seconds)})


def login_rules(request: Request, role: str, email: str) -> list[tuple[tuple, int, int]]:
    return [
        (("login", role, email, client_ip(request)), 5, 900),
        (("login-account", role, email), 30, 900),
    ]


def check_login(rules: list[tuple[tuple, int, int]]) -> None:
    seconds = limiter.wait(*rules)
    if seconds:
        minutes = -(-seconds // 60)
        _refuse(seconds, f"Too many failed sign-ins. Try again in {minutes} minute{'' if minutes == 1 else 's'}, or reset your password.")


def access_rules(request: Request, reference: str) -> list[tuple[tuple, int, int]]:
    return [
        (("booking-access", reference, client_ip(request)), 5, 900),
        (("booking-access-all", reference), 20, 900),
    ]


def check_access(rules: list[tuple[tuple, int, int]]) -> None:
    seconds = limiter.wait(*rules)
    if seconds:
        minutes = -(-seconds // 60)
        _refuse(seconds, f"Too many wrong tries. Try again in {minutes} minute{'' if minutes == 1 else 's'}.")


def email_allowed(kind: str, email: str) -> bool:
    return not limiter.take((("email", kind, email.lower()), 3, 3600))


def check_email_allowed(kind: str, email: str) -> None:
    if not email_allowed(kind, email):
        _refuse(3600, "We have sent several emails to this address already. Check your spam folder, or try again in an hour.")
