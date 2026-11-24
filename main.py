
from datetime import datetime, timedelta

customers = {}
bookings = {}
services = {}
providers = {}

yearly_counters = {
    "customers": {},
    "bookings": {},
    "services": {},
    "providers": {}
}

DAYS = [
    "Monday", "Tuesday", "Wednesday",
    "Thursday", "Friday", "Saturday", "Sunday"
]


# ID GENERATION

def generate_id(category):
    year_str = str(datetime.now().year)
    prefix = year_str[-2:]

    count = yearly_counters[category].get(prefix, 0) + 1
    yearly_counters[category][prefix] = count

    sequence = str(count).zfill(3)
    return int(prefix + sequence)


def generate_customer_id():
    return generate_id("customers")


def generate_booking_id():
    return generate_id("bookings")


def generate_service_id():
    return generate_id("services")


def generate_provider_id():
    return generate_id("providers")


# APPOINTMENT VALIDATION

def validate_appointment(date_input, time_input):
    try:
        appointment = datetime.strptime(
            f"{date_input} {time_input}",
            "%Y-%m-%d %H:%M"
        )
    except ValueError:
        print("Invalid date or time. Use YYYY-MM-DD and HH:MM.")
        return False

    if appointment <= datetime.now():
        print("You cannot book an appointment in the past.")
        return False

    return True


# PROVIDER MANAGEMENT

def get_daily_availability():
    availability = {}

    print("\nSet your weekly availability.")
    print("Example: 09:00-12:00, 13:00-17:00")
    print("Leave blank if unavailable that day.")

    for day in DAYS:
        while True:
            user_input = input(f"\n{day}: ").strip()

            if not user_input:
                availability[day] = []
                break

            try:
                windows = []

                for period in user_input.split(","):
                    start, end = period.strip().split("-")

                    start_time = datetime.strptime(
                        start.strip(), "%H:%M"
                    )
                    end_time = datetime.strptime(
                        end.strip(), "%H:%M"
                    )

                    if start_time >= end_time:
                        raise ValueError

                    windows.append((
                        start_time.strftime("%H:%M"),
                        end_time.strftime("%H:%M")
                    ))

                windows.sort()

                # Prevent overlapping availability windows.
                for i in range(1, len(windows)):
                    if windows[i][0] < windows[i - 1][1]:
                        raise ValueError

                availability[day] = windows
                break

            except ValueError:
                print(
                    "Invalid availability. Use HH:MM-HH:MM "
                    "and ensure periods do not overlap."
                )

    return availability


def add_provider(providers):
    name = input("Enter provider name: ").strip()

    if not name:
        print("Provider name cannot be empty.")
        return

    availability = get_daily_availability()
    provider_id = generate_provider_id()

    providers[provider_id] = {
        "name": name,
        "availability": availability
    }

    print(f"\nProvider added successfully: #{provider_id}")


def view_providers(providers):
    if not providers:
        print("No providers registered.")
        return

    print("\nRegistered Providers:")

    for provider_id, provider in providers.items():
        print(f"\nProvider ID: {provider_id}")
        print(f"Name: {provider['name']}")

        for day, windows in provider["availability"].items():
            if windows:
                periods = ", ".join(
                    f"{start}-{end}" for start, end in windows
                )
                print(f"{day}: {periods}")
            else:
                print(f"{day}: Unavailable")


# CUSTOMER MANAGEMENT

def add_customer(customers):
    first_name = input("First name: ").strip()
    last_name = input("Last name: ").strip()

    if not first_name or not last_name:
        print("First name and last name are required.")
        return

    customer_id = generate_customer_id()

    customers[customer_id] = {
        "first_name": first_name,
        "last_name": last_name
    }

    print(
        f"Customer added successfully: "
        f"ID #{customer_id} {first_name} {last_name}"
    )


def view_customers(customers):
    if not customers:
        print("No registered customers.")
        return

    print("\nRegistered Customers:")

    for customer_id, customer in customers.items():
        print(f"\nCustomer ID: {customer_id}")
        print(f"First Name: {customer['first_name']}")
        print(f"Last Name: {customer['last_name']}")


# SERVICE MANAGEMENT

def add_service(services, providers):
    if not providers:
        print("Register a provider first.")
        return

    view_providers(providers)

    try:
        provider_id = int(input("\nEnter Provider ID: "))
    except ValueError:
        print("Invalid provider ID.")
        return

    if provider_id not in providers:
        print("Provider not found.")
        return

    name = input("Enter service name: ").strip()

    if not name:
        print("Service name cannot be empty.")
        return

    pricing_type = input(
        "Pricing type (Hourly/Fixed): "
    ).strip().lower()

    if pricing_type == "hourly":
        pricing_type = "HOURLY"
    elif pricing_type == "fixed":
        pricing_type = "FIXED"
    else:
        print("Enter either Hourly or Fixed.")
        return

    try:
        price = float(input("Enter service price: "))
    except ValueError:
        print("Enter a valid numeric price.")
        return

    if price <= 0:
        print("Price must be greater than zero.")
        return

    duration = 1

    service_id = generate_service_id()

    services[service_id] = {
        "provider_id": provider_id,
        "name": name,
        "pricing_type": pricing_type,
        "price": price,
        "duration": duration
    }

    print(f"Service '{name}' added successfully!")


def view_services(services, provider_id=None):
    found = False

    print("\nAvailable Services:")

    for service_id, service in services.items():

        # Only show services belonging to the selected provider.
        if (
            provider_id is not None
            and service["provider_id"] != provider_id
        ):
            continue

        found = True

        print(f"\nService ID: {service_id}")
        print(f"Provider ID: {service['provider_id']}")
        print(f"Name: {service['name']}")
        print(f"Pricing Type: {service['pricing_type']}")
        print(f"Price: N${service['price']:.2f}")

        if service["pricing_type"] == "HOURLY":
            print("Price Unit: Per hour")
        else:
            print("Price Unit: Per appointment")

        print(f"Default Duration: {service['duration']} hour(s)")

    if not found:
        print("No services available.")


# PRICING

def calculate_price(service, duration):
    pricing_type = service["pricing_type"]
    price = service["price"]

    if pricing_type == "HOURLY":
        total = price * duration
    elif pricing_type == "FIXED":
        total = price
    else:
        raise ValueError("Invalid pricing type.")

    return total


# PROVIDER AVAILABILITY CHECK

def check_provider_availability(provider, date, start_time, duration):
    appointment_start = datetime.strptime(
        f"{date} {start_time}",
        "%Y-%m-%d %H:%M"
    )

    appointment_end = appointment_start + timedelta(hours=duration)

    # Appointments cannot cross midnight.
    if appointment_end.date() != appointment_start.date():
        return False

    day = appointment_start.strftime("%A")
    daily_windows = provider["availability"].get(day, [])

    for window_start, window_end in daily_windows:
        available_start = datetime.strptime(
            f"{date} {window_start}",
            "%Y-%m-%d %H:%M"
        )

        available_end = datetime.strptime(
            f"{date} {window_end}",
            "%Y-%m-%d %H:%M"
        )

        # The entire appointment must fit inside one availability window.
        if (
            appointment_start >= available_start
            and appointment_end <= available_end
        ):
            return True

    return False


# BOOKING CONFLICT CHECK

def check_booking_conflict(
    bookings, provider_id, date, start_time, duration
):
    new_start = datetime.strptime(
        f"{date} {start_time}",
        "%Y-%m-%d %H:%M"
    )

    new_end = new_start + timedelta(hours=duration)

    if new_end.date() != new_start.date():
        return True

    for booking in bookings.values():

        # Ignore bookings belonging to other providers.
        if booking["provider_id"] != provider_id:
            continue

        # Ignore bookings on different dates.
        if booking["date"] != date:
            continue

        # Cancelled bookings do not block availability.
        if booking["status"] == "CANCELLED":
            continue

        existing_start = datetime.strptime(
            f"{booking['date']} {booking['start_time']}",
            "%Y-%m-%d %H:%M"
        )

        existing_end = existing_start + timedelta(
            hours=booking["duration"]
        )

        # Detect overlapping appointment periods.
        if existing_start < new_end and existing_end > new_start:
            return True

    return False


# BOOKING MANAGEMENT

def add_booking(customers, bookings, services, providers):

    # Select customer.
    try:
        customer_id = int(input("Enter Customer ID: "))
    except ValueError:
        print("Invalid customer ID.")
        return

    if customer_id not in customers:
        print("Customer not found.")
        return

    customer = customers[customer_id]

    # Select provider.
    if not providers:
        print("No providers registered.")
        return

    view_providers(providers)

    try:
        provider_id = int(input("\nEnter Provider ID: "))
    except ValueError:
        print("Invalid provider ID.")
        return

    if provider_id not in providers:
        print("Provider not found.")
        return

    provider = providers[provider_id]

    # Display services belonging to this provider.
    print(f"\nServices offered by {provider['name']}:")

    provider_services = {
        service_id: service
        for service_id, service in services.items()
        if service["provider_id"] == provider_id
    }

    if not provider_services:
        print("This provider has no registered services.")
        return

    view_services(services, provider_id)

    # Select service.
    try:
        service_id = int(input("\nEnter Service ID: "))
    except ValueError:
        print("Invalid service ID.")
        return

    if service_id not in provider_services:
        print("Service not found for this provider.")
        return

    service = services[service_id]

    # Get appointment date and time.
    date_input = input(
        "Appointment Date (YYYY-MM-DD): "
    ).strip()

    time_input = input(
        "Appointment Start Time (HH:MM): "
    ).strip()

    if not validate_appointment(date_input, time_input):
        return

    # Determine appointment duration.
    if service["pricing_type"] == "HOURLY":
        try:
            duration = float(
                input("Enter appointment duration in hours: ")
            )
        except ValueError:
            print("Enter a valid duration.")
            return

        if duration <= 0:
            print("Duration must be greater than zero.")
            return
    else:
        duration = service["duration"]

    # Check the provider's working hours.
    if not check_provider_availability(
        provider, date_input, time_input, duration
    ):
        print(
            f"{provider['name']} is unavailable "
            "during this period."
        )
        return

    # Check for conflicting bookings.
    if check_booking_conflict(
        bookings, provider_id, date_input, time_input, duration
    ):
        print("This appointment conflicts with an existing booking.")
        return

    # Calculate booking price.
    total_price = calculate_price(service, duration)

    # Display booking summary.
    print("\nBooking Summary:")
    print(f"Customer: {customer['first_name']} {customer['last_name']}")
    print(f"Provider: {provider['name']}")
    print(f"Service: {service['name']}")
    print(f"Date: {date_input}")
    print(f"Start Time: {time_input}")
    print(f"Duration: {duration} hour(s)")
    print(f"Pricing Type: {service['pricing_type']}")
    print(f"Unit Price: N${service['price']:.2f}")
    print(f"Total Price: N${total_price:.2f}")

    confirmation = input(
        "\nConfirm Booking? (Yes/No): "
    ).strip().lower()

    if confirmation not in ["yes", "y"]:
        print("Booking cancelled.")
        return

    # Save booking.
    booking_id = generate_booking_id()

    bookings[booking_id] = {
        "customer_id": customer_id,
        "provider_id": provider_id,
        "service_id": service_id,
        "service_name": service["name"],
        "provider_name": provider["name"],
        "date": date_input,
        "start_time": time_input,
        "duration": duration,
        "pricing_type": service["pricing_type"],
        "price": service["price"],
        "total_price": total_price,
        "status": "SCHEDULED"
    }

    print(f"Booking added successfully: Booking #{booking_id}")


def view_bookings(customers, bookings):
    if not bookings:
        print("No bookings available.")
        return

    print("\nExisting Bookings:")

    for booking_id, booking in bookings.items():
        customer = customers[booking["customer_id"]]

        print(f"\nBooking Number: #{booking_id}")
        print(
            f"Customer: {customer['first_name']} "
            f"{customer['last_name']}"
        )
        print(f"Provider: {booking['provider_name']}")
        print(f"Service: {booking['service_name']}")
        print(f"Date: {booking['date']}")
        print(f"Start Time: {booking['start_time']}")
        print(f"Duration: {booking['duration']} hour(s)")
        print(f"Pricing Type: {booking['pricing_type']}")
        print(f"Unit Price: N${booking['price']:.2f}")
        print(f"Total Due: N${booking['total_price']:.2f}")
        print(f"Status: {booking['status']}")


def cancel_booking(bookings):
    try:
        booking_id = int(input("\nEnter Booking ID to cancel: "))
    except ValueError:
        print("Invalid input. Enter a numeric booking ID.")
        return

    if booking_id not in bookings:
        print("Booking ID does not exist.")
        return

    if bookings[booking_id]["status"] == "CANCELLED":
        print("This booking is already cancelled.")
        return

    bookings[booking_id]["status"] = "CANCELLED"

    print(f"Booking #{booking_id} cancelled successfully.")


# MAIN MENU

while True:
    print("\n========== BOOKIT ==========")
    print("1. Register Provider")
    print("2. View Providers")
    print("3. Add Customer")
    print("4. View Customers")
    print("5. Add Service")
    print("6. View Services")
    print("7. Create Booking")
    print("8. View Bookings")
    print("9. Cancel Booking")
    print("10. Exit")

    choice = input("\nSelect an option: ").strip()

    if choice == "1":
        add_provider(providers)
    elif choice == "2":
        view_providers(providers)
    elif choice == "3":
        add_customer(customers)
    elif choice == "4":
        view_customers(customers)
    elif choice == "5":
        add_service(services, providers)
    elif choice == "6":
        view_services(services)
    elif choice == "7":
        add_booking(customers, bookings, services, providers)
    elif choice == "8":
        view_bookings(customers, bookings)
    elif choice == "9":
        cancel_booking(bookings)
    elif choice == "10":
        print("End of program.")
        break
    else:
        print("Invalid option.")
