import type { Booking, DashboardStat } from "@/types";
import type { Service } from "@/types";

export const dashboardStats: DashboardStat[] = [
  {
    title: "Total Bookings",
    value: "128",
    change: "+12.5%",
    description: "Compared to last month",
    trend: "up",
  },
  {
    title: "Upcoming Appointments",
    value: "18",
    change: "+4.2%",
    description: "Compared to last month",
    trend: "up",
  },
  {
    title: "Total Revenue",
    value: "N$ 8,450",
    change: "+8.3%",
    description: "Compared to last month",
    trend: "up",
  },
  {
    title: "Cancelled Bookings",
    value: "6",
    change: "-2.1%",
    description: "Compared to last month",
    trend: "down",
  },
];

export const recentBookings: Booking[] = [
  {
    id: "BK-1001",
    customerName: "Michael Jackson",
    serviceName: "Mathematics Tutoring",
    date: "2026-11-25",
    time: "09:00",
    duration: 60,
    price: 150,
    status: "CONFIRMED",
  },
  {
    id: "BK-1002",
    customerName: "Scotts Maphuma",
    serviceName: "Programming Lessons",
    date: "2026-11-25",
    time: "11:00",
    duration: 90,
    price: 225,
    status: "PENDING",
  },
  {
    id: "BK-1003",
    customerName: "Cooper Flagg",
    serviceName: "Mathematics Tutoring",
    date: "2026-11-26",
    time: "14:00",
    duration: 60,
    price: 150,
    status: "CONFIRMED",
  },
  {
    id: "BK-1004",
    customerName: "Michael Olise",
    serviceName: "Physics Tutoring",
    date: "2026-11-27",
    time: "10:00",
    duration: 60,
    price: 175,
    status: "COMPLETED",
  },
  {
    id: "BK-1005",
    customerName: "Chris Hamsworth",
    serviceName: "Programming Lessons",
    date: "2026-11-28",
    time: "13:00",
    duration: 90,
    price: 225,
    status: "CANCELLED",
  },
];

export const weeklyActivity = [
  { day: "Mon", bookings: 8 },
  { day: "Tue", bookings: 12 },
  { day: "Wed", bookings: 6 },
  { day: "Thu", bookings: 15 },
  { day: "Fri", bookings: 10 },
  { day: "Sat", bookings: 5 },
  { day: "Sun", bookings: 3 },
];



export const initialServices: Service[] = [
  {
    id: "SRV-001",
    providerId: "PRV-001",
    name: "Mathematics Tutoring",
    description: "Individual mathematics tutoring sessions.",
    pricingType: "HOURLY",
    price: 150,
    duration: 60,
    isActive: true,
  },
  {
    id: "SRV-002",
    providerId: "PRV-001",
    name: "Programming Lessons",
    description: "Programming fundamentals and practical coding.",
    pricingType: "HOURLY",
    price: 150,
    duration: 90,
    isActive: true,
  },
  {
    id: "SRV-003",
    providerId: "PRV-001",
    name: "Exam Preparation",
    description: "A complete examination preparation session.",
    pricingType: "FIXED",
    price: 350,
    duration: 120,
    isActive: true,
  },
];
