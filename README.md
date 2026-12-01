# AK Mobifix Repair

Doorstep phone repair apps for AK Mobifix (Indirapuram, Vaishali, Ramnagar Extension).
Separate from the wholesale parts apps: own code, own Supabase project (`akmobifix-repair`).

| App | Folder | Who | Where it runs |
| --- | --- | --- | --- |
| **AK Mobifix Repair** | `apps/customer` | Customers | Android, iPhone, web |
| **AK Mobifix Staff** | `apps/staff` | Technician, pickup/delivery rider, bench camera phone | Android |
| **AK Mobifix Admin** | `apps/admin` | Owner / manager | Laptop browser, Android |

## How a repair flows

1. **Customer** picks the phone model, taps the problems (or uses the guided check and touch test),
   ticks the phone's current condition, chooses part quality (Local / OEM / Original) and sees the price,
   then picks area, address and pickup time, accepts the terms and books.
2. **Admin** checks the booking, confirms the price (or sends a new price for the customer to OK),
   and assigns a rider and technician.
3. **Rider** goes to the door, takes at least 2 photos, seals the phone, and enters the **pickup code**
   the customer reads from their app.
4. **Technician** taps *Start repair*. The **bench camera phone** (Staff app in camera mode) sends a
   new picture every 2 seconds, and the customer watches it live in the tracker.
   Extra faults are sent to the customer to approve before any extra work.
   A quality checklist must be ticked before *Ready*.
5. **Rider** delivers, the customer checks the phone and gives the **delivery code**, rider marks payment
   (UPI / cash / card). The customer gets a warranty card in the app.

## Who can see what

| | Customer | Rider | Technician | Bench camera | Admin |
| --- | --- | --- | --- | --- | --- |
| Own bookings, codes | Yes | – | – | – | All |
| Jobs | Own | Assigned to them | Phones at the bench | Phones on the bench | All |
| Pickup / delivery codes | Yes | No (database checks them) | No | No | Yes |
| Part cost | No | No | No | No | Yes |

All writes go through database functions that check the role and the job's step.

## Folders

| Folder | What it is |
| --- | --- |
| `supabase/migrations/` | Database: tables, rules, prices, phone models |
| `supabase/functions/signup/` | Creates mobile-number + password accounts (customers and crew) |
| `data/models.txt` | Phone brands and models; `scripts/build_models_sql.py` turns it into a migration |
| `tests/` | Automatic checks of the repair rules (`./tests/run_tests.sh`) |

## Run an app

```bash
cd apps/customer   # or apps/staff, apps/admin
cp .env.example .env   # fill in the Supabase URL and publishable key
npm install
npx expo start         # press w for web, or scan the QR code with Expo Go
```

APK: `npx eas-cli@latest build --profile preview --platform android`

Admin in the browser: `cd apps/admin && npx expo export --platform web`, then host the `dist` folder.

## Before going live

- Settings tab in Admin: WhatsApp number, call number, GSTIN, Udyam number, visit fee.
- Prices tab: set real prices and part costs (the starting prices are placeholders).
- Crew tab: add technicians, riders and the bench camera phone by mobile number.
- Replace the app icons in each `assets/` folder with the AK Mobifix Repair logo.
