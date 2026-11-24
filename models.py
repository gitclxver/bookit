from datetime import datetime, timedelta

def calculate_end_time(start_time, duration):

    start = datetime.strptime(start_time, "%H:%M")

    end = start + timedelta(hours=duration)

    return end.strftime("%H:%M")


print(calculate_end_time("09:00", 1))
print(calculate_end_time("09:00", 2))
print(calculate_end_time("13:30", 1.5))
print(calculate_end_time("16:00", 2))