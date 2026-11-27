"use client";

import { useState } from "react";
import {
  Clock,
  Banknote,
  Pencil,
  Trash2,
  Plus,
  AlertTriangle,
  X,
} from "lucide-react";
import type { Service } from "@/types";
import { initialServices } from "@/lib/mock-data";

export default function ServicesPage() {
  const [services, setServices] = useState<Service[]>(initialServices);
  const [serviceToDelete, setServiceToDelete] = useState<Service | null>(null);

  function confirmDelete() {
    if (!serviceToDelete) return;
    setServices((currentServices) =>
      currentServices.filter((service) => service.id !== serviceToDelete.id),
    );
    setServiceToDelete(null);
  }

  return (
    <div className="space-y-6">
      {/* Header with animated icon-only plus button */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Services</h1>
          <p className="text-sm text-gray-500">
            Manage the services you offer to your customers.
          </p>
        </div>

        <button
          type="button"
          aria-label="Add service"
          className="cursor-pointer p-1.5 text-gray-900 transition-all duration-200 ease-out hover:scale-125 hover:rotate-90 hover:text-gray-600 active:scale-95"
        >
          <Plus className="h-5 w-5" strokeWidth={2.5} />
        </button>
      </div>

      {/* Responsive Grid */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {services.map((service) => (
          <div
            key={service.id}
            className="flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
          >
            <div>
              {/* Card Header: Title, Status Badge & Action Icons */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <h2 className="font-semibold text-gray-900 leading-snug">
                    {service.name}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      service.isActive
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        service.isActive ? "bg-emerald-500" : "bg-gray-400"
                      }`}
                    />
                    {service.isActive ? "Active" : "Inactive"}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Edit ${service.name}`}
                    className="cursor-pointer rounded-lg p-2 text-gray-400 transition-all duration-200 ease-out hover:scale-110 hover:bg-gray-100 hover:text-gray-700 active:scale-95"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setServiceToDelete(service)}
                    aria-label={`Delete ${service.name}`}
                    className="cursor-pointer rounded-lg p-2 text-gray-400 transition-all duration-200 ease-out hover:scale-110 hover:bg-red-50 hover:text-red-600 active:scale-95"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <p className="mt-3 text-sm text-gray-500 line-clamp-2">
                {service.description}
              </p>
            </div>

            {/* Card Footer: Metadata with Icons */}
            <div className="mt-5 flex items-center gap-5 border-t border-gray-100 pt-4 text-sm text-gray-600">
              <div className="flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-gray-400" />
                <span>{service.duration} mins</span>
              </div>

              <div className="flex items-center gap-1.5">
                <Banknote className="h-4 w-4 text-gray-400" />
                <span>
                  N${service.price}
                  {service.pricingType === "HOURLY" ? " / hr" : " fixed"}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Confirm Delete Modal */}
      {serviceToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
          onClick={() => setServiceToDelete(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    Delete Service
                  </h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Are you sure you want to delete{" "}
                    <span className="font-medium text-gray-800">
                      {serviceToDelete.name}
                    </span>
                    ? This action cannot be undone.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setServiceToDelete(null)}
                className="cursor-pointer rounded-lg p-1 text-gray-400 transition-all duration-200 ease-out hover:scale-110 hover:bg-gray-100 hover:text-gray-600 active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setServiceToDelete(null)}
                className="cursor-pointer rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition-all duration-150 hover:bg-gray-50 active:scale-95"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="cursor-pointer rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-all duration-150 hover:bg-red-700 active:scale-95"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
