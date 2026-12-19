"""Writes the sample workbook. City coordinates are real, stores and numbers are made up."""
import sys
from openpyxl import Workbook
from openpyxl.styles import Font

# City, region, latitude, longitude, monthly sales
STORES = [
    ("Houston", "Gulf Coast", 29.7604, -95.3698, 412000), ("Galveston", "Gulf Coast", 29.3013, -94.7977, 88000),
    ("Corpus Christi", "Gulf Coast", 27.8006, -97.3964, 151000), ("Beaumont", "Gulf Coast", 30.0802, -94.1266, 97000),
    ("Victoria", "Gulf Coast", 28.8053, -97.0036, 54000), ("Austin", "Central", 30.2672, -97.7431, 298000),
    ("San Antonio", "Central", 29.4241, -98.4936, 331000), ("Waco", "Central", 31.5493, -97.1467, 112000),
    ("Temple", "Central", 31.0982, -97.3428, 61000), ("College Station", "Central", 30.6280, -96.3344, 103000),
    ("Dallas", "North", 32.7767, -96.7970, 386000), ("Fort Worth", "North", 32.7555, -97.3308, 244000),
    ("Tyler", "North", 32.3513, -95.3011, 92000), ("Wichita Falls", "North", 33.9137, -98.4934, 58000),
    ("Abilene", "North", 32.4487, -99.7331, 73000), ("Amarillo", "Panhandle", 35.2220, -101.8313, 126000),
    ("Lubbock", "Panhandle", 33.5779, -101.8552, 148000), ("El Paso", "West", 31.7619, -106.4850, 207000),
    ("Midland", "West", 31.9973, -102.0779, 119000), ("San Angelo", "West", 31.4638, -100.4370, 49000),
    ("Del Rio", "West", 29.3627, -100.8968, 36000), ("Laredo", "South", 27.5306, -99.4803, 134000),
    ("McAllen", "South", 26.2034, -98.2300, 171000), ("Brownsville", "South", 25.9017, -97.4975, 98000),
]
FLAGSHIP_SALES = 240000

book = Workbook()
sheet = book.active
sheet.title = "Stores"
sheet.append(["City", "Region", "Store type", "Monthly sales", "Staff", "Latitude", "Longitude"])
for i, (city, region, lat, lng, sales) in enumerate(STORES):
    kind = "Flagship" if sales > FLAGSHIP_SALES else ("Outlet", "Standard")[i % 2]
    sheet.append([city, region, kind, sales, 4 + sales // 15000, lat, lng])
for cell in sheet[1]:
    cell.font = Font(bold=True)
sheet.column_dimensions["A"].width = 18
book.save(sys.argv[1])
