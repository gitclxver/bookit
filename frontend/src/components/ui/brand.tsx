import Link from "next/link";

export default function Brand({
  href = "/",
  onClick,
}: {
  href?: string;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label="BookIT home"
      className="group inline-flex items-center text-[25px] font-extrabold tracking-[-1.8px]"
    >
      <span className="text-[#1E1248]">Book</span>
      <span className="text-[#6D45D9]">IT</span>
      <span className="ml-1 mt-3 h-1.5 w-1.5 rounded-full bg-[#6D45D9] transition duration-500 group-hover:scale-150" />
    </Link>
  );
}
