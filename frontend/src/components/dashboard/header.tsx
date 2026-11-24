"use client";

import { Menu, Bell } from "lucide-react";

interface HeaderProps {
  onMenuClick: () => void;
}

export default function Header({ onMenuClick }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur sm:px-8">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
        >
          <Menu size={22} />
        </button>

        <div>
          <p className="text-sm font-semibold text-slate-900">
            Provider Workspace
          </p>
          <p className="hidden text-xs text-slate-500 sm:block">
            Manage your business and appointments
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative">
          <Bell size={20} className="text-slate-500" />
          <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-blue-600" />
        </div>

        <div className="flex items-center gap-3 border-l border-slate-200 pl-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">
            JD
          </div>

          <div className="hidden sm:block">
            <p className="text-sm font-semibold text-slate-800">Tino Mpofu</p>
            <p className="text-xs text-slate-500">Service Provider</p>
          </div>
        </div>
      </div>
    </header>
  );
}
