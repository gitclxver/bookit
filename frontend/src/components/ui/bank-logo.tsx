import Image from "next/image";
import { Banknote, Building2, Smartphone } from "lucide-react";
import { isWalletMethod } from "@/lib/format";
import type { PaymentMethodType } from "@/types/api";

export const BANKS = [
  { name: "FNB Namibia", logo: "/banks/fnb.svg", match: /\bfnb\b|first national|pay\s*(to|2)\s*cell/i },
  {
    name: "Standard Bank",
    logo: "/banks/standard-bank.png",
    match: /standard\s*bank|blue\s*wallet/i,
  },
  {
    name: "Bank Windhoek",
    logo: "/banks/bank-windhoek.png",
    match: /(bank\s*windhoek|easy\s*wallet)/i,
  },
  { name: "Nedbank", logo: "/banks/nedbank.svg", match: /nedbank/i },
];

export const WALLETS: {
  name: string;
  type: PaymentMethodType;
  bank: string;
}[] = [
  { name: "eWallet", type: "EWALLET", bank: "FNB Namibia" },
  { name: "PayToCell", type: "MOBILE_WALLET", bank: "FNB Namibia" },
  { name: "EasyWallet", type: "EASYWALLET", bank: "Bank Windhoek" },
  { name: "Blue Wallet", type: "MOBILE_WALLET", bank: "Standard Bank" },
];

interface MethodLike {
  method_type: string;
  display_name: string;
  bank_name?: string | null;
}

export function findBank(text?: string | null) {
  return text ? BANKS.find((bank) => bank.match.test(text)) : undefined;
}

export function findWallet(method: MethodLike) {
  const bank = findBank(method.bank_name) ?? findBank(method.display_name);
  return WALLETS.find(
    (wallet) =>
      wallet.type === method.method_type &&
      (wallet.type !== "MOBILE_WALLET" || wallet.bank === bank?.name),
  );
}

export function groupMethods<T extends MethodLike>(methods: T[]) {
  const cash = (method: T) => method.method_type === "CASH";
  const wallet = (method: T) => isWalletMethod(method.method_type);
  return [
    { label: "Mobile wallets", methods: methods.filter(wallet) },
    {
      label: "Bank transfer",
      methods: methods.filter((method) => !wallet(method) && !cash(method)),
    },
    { label: "In person", methods: methods.filter(cash) },
  ].filter((group) => group.methods.length > 0);
}

export function bankFor(method: MethodLike) {
  if (method.method_type === "CASH") return undefined;
  if (method.bank_name) return findBank(method.bank_name);
  return (
    findBank(method.display_name) ??
    BANKS.find((bank) => bank.name === findWallet(method)?.bank)
  );
}

export function BankImage({ bank }: { bank: (typeof BANKS)[number] }) {
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-[#fff] p-1.5">
      <Image
        src={bank.logo}
        alt=""
        width={64}
        height={64}
        unoptimized
        loading="eager"
        className="h-full w-full object-contain"
      />
    </span>
  );
}

export default function MethodLogo({ method }: { method: MethodLike }) {
  const bank = bankFor(method);
  if (bank) return <BankImage bank={bank} />;
  const Icon =
    method.method_type === "CASH"
      ? Banknote
      : isWalletMethod(method.method_type)
        ? Smartphone
        : Building2;
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-blue-600">
      <Icon size={20} />
    </span>
  );
}
