"use client";

import { useMemo, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Clock,
  Banknote,
  X,
  Search,
  Power,
} from "lucide-react";

import type { PricingType, Service } from "@/types";
import { initialServices } from "@/lib/mock-data";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { useCurrentProvider } from "@/hooks/use-current-provider";

const EMPTY_SERVICES: Service[] = [];

const blankForm = {
  name: "",
  description: "",
  pricingType: "HOURLY" as PricingType,
  price: 150,
  duration: 60,
  isActive: true,
};

export default function ServicesPage() {
  const { currentProvider, isLoaded: providerLoaded } = useCurrentProvider();

  const [services, setServices, servicesLoaded] = useLocalStorage<Service[]>(
    "bookit_services",
    initialServices,
  );

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [form, setForm] = useState(blankForm);

  const providerServices = useMemo(
    () =>
      services.filter((service) => service.providerId === currentProvider.id),
    [services, currentProvider.id],
  );

  const filteredServices = providerServices.filter(
    (service) =>
      service.name.toLowerCase().includes(search.toLowerCase()) ||
      service.description.toLowerCase().includes(search.toLowerCase()),
  );

  function openCreateModal() {
    setEditingId(null);
    setForm({ ...blankForm });
    setShowModal(true);
  }

  function openEditModal(service: Service) {
    setEditingId(service.id);

    setForm({
      name: service.name,
      description: service.description,
      pricingType: service.pricingType,
      price: service.price,
      duration: service.duration,
      isActive: service.isActive,
    });

    setShowModal(true);
  }

  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.name.trim()) return;

    if (form.duration < 5 || form.duration % 5 !== 0 || form.price <= 0) {
      alert("Enter a valid price and a duration in 5-minute increments.");
      return;
    }

    if (editingId) {
      setServices((previous) =>
        previous.map((service) =>
          service.id === editingId && service.providerId === currentProvider.id
            ? {
                ...service,
                name: form.name.trim(),
                description: form.description.trim(),
                pricingType: form.pricingType,
                price: form.price,
                duration: form.duration,
                isActive: form.isActive,
              }
            : service,
        ),
      );
    } else {
      const newService: Service = {
        id: `SRV-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        providerId: currentProvider.id,
        name: form.name.trim(),
        description: form.description.trim(),
        pricingType: form.pricingType,
        price: form.price,
        duration: form.duration,
        isActive: form.isActive,
      };

      setServices((previous) => [...previous, newService]);
    }

    setShowModal(false);
    setEditingId(null);
    setForm({ ...blankForm });
  }

  function deleteService(service: Service) {
    const confirmed = window.confirm(
      `Delete "${service.name}"? Existing bookings will not be deleted.`,
    );

    if (!confirmed) return;

    setServices((previous) =>
      previous.filter(
        (item) =>
          !(item.id === service.id && item.providerId === currentProvider.id),
      ),
    );
  }

  function toggleService(service: Service) {
    setServices((previous) =>
      previous.map((item) =>
        item.id === service.id && item.providerId === currentProvider.id
          ? { ...item, isActive: !item.isActive }
          : item,
      ),
    );
  }

  if (!providerLoaded || !servicesLoaded) {
    return <p className="text-sm text-slate-500">Loading services...</p>;
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-blue-600">
            Manage what you offer
          </p>

          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
            Services
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Manage the services offered by {currentProvider.name}.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus size={18} />
          Add service
        </button>
      </div>

      <div className="relative max-w-md">
        <Search
          size={18}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search services..."
          className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
        />
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {filteredServices.map((service) => (
          <div
            key={service.id}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate font-semibold text-slate-900">
                  {service.name}
                </h2>

                <span
                  className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                    service.isActive
                      ? "bg-green-50 text-green-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {service.isActive ? "Active" : "Inactive"}
                </span>
              </div>

              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => openEditModal(service)}
                  title="Edit service"
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <Pencil size={17} />
                </button>

                <button
                  type="button"
                  onClick={() => deleteService(service)}
                  title="Delete service"
                  className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </div>

            <p className="mt-4 min-h-10 text-sm leading-6 text-slate-500">
              {service.description || "No description provided."}
            </p>

            <div className="mt-5 flex flex-wrap gap-4 border-t border-slate-100 pt-5">
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Clock size={16} className="text-slate-400" />
                {service.duration} minutes
              </div>

              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Banknote size={16} className="text-slate-400" />
                {service.pricingType === "HOURLY" ? "Hourly" : "Fixed"}
              </div>
            </div>

            <div className="mt-5 flex items-end justify-between border-t border-slate-100 pt-5">
              <div>
                <p className="text-xs text-slate-400">
                  {service.pricingType === "HOURLY"
                    ? "Price per hour"
                    : "Fixed price"}
                </p>

                <p className="mt-1 text-xl font-bold text-slate-900">
                  N$ {service.price.toFixed(2)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => toggleService(service)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${
                  service.isActive
                    ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    : "bg-green-50 text-green-700 hover:bg-green-100"
                }`}
              >
                <Power size={14} />
                {service.isActive ? "Deactivate" : "Activate"}
              </button>
            </div>
          </div>
        ))}

        {filteredServices.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <p className="font-medium text-slate-700">No services found</p>
            <p className="mt-1 text-sm text-slate-500">
              Add a service to start accepting bookings.
            </p>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/40 p-4">
          <div className="my-auto w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {editingId ? "Edit service" : "Create service"}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  This service will belong to {currentProvider.name}.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-6 space-y-5">
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Service name
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      name: event.target.value,
                    }))
                  }
                  placeholder="e.g. Mathematics Tutoring"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      description: event.target.value,
                    }))
                  }
                  placeholder="Describe what this service includes..."
                  className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Pricing type
                  </label>
                  <select
                    value={form.pricingType}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        pricingType: event.target.value as PricingType,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="HOURLY">Hourly</option>
                    <option value="FIXED">Fixed price</option>
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Price (N$)
                  </label>
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.price}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        price: Number(event.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Default appointment duration
                </label>
                <input
                  required
                  type="number"
                  min="5"
                  step="5"
                  value={form.duration}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      duration: Number(event.target.value),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                />
                <p className="mt-1 text-xs text-slate-400">
                  Use increments of five minutes. This is the default duration
                  when a customer books this service.
                </p>
              </div>

              <label className="flex items-center gap-3 rounded-xl bg-slate-50 p-4">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      isActive: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-blue-600"
                />
                <span className="text-sm text-slate-700">
                  Make this service active and available for bookings
                </span>
              </label>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  {editingId ? "Save changes" : "Create service"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
