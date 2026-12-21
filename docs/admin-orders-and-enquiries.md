# Orders, availability enquiries and arrival alerts

Checkout submissions are managed in **Orders** (`/admin/orders`). **Enquiry** (`/admin/enquiries`) combines customer, dealer and installer availability requests. Out-of-stock and existing on-demand requests stay in that queue. **Order on WhatsApp** keeps its independent queue and permissions.

Existing checkout records are classified by their source and enquiry type; no records need to be copied or deleted. Old detail links redirect to the appropriate admin page. The backend checks the actual record's section for reads, status changes, notes and billing actions.

Employee roles can grant separate Orders and Enquiry access. Existing roles with customer/dealer enquiry permissions retain their corresponding account-type scope until an explicit new section permission is saved. WhatsApp access remains independent.

Incoming alerts include customer name, B2B/B2C/Installer type and reference number. They stack without a timeout, remain across reloads in the same browser tab, and disappear individually when opened or dismissed. Their links open the corresponding order or enquiry. Sound follows the existing browser sound-unlock control.

Live schemes add an Offer flag to eligible catalog and homepage product cards. Product details link each qualifying scheme. Paused, expired and future schemes do not create flags.

Dealer registration and dealer upgrade forms no longer request Aadhaar numbers or photos. GST is the required dealer document; optional PAN/Udyam uploads remain available. Historical Aadhaar documents are preserved and no longer offered for replacement in the storefront profile. Installer document options are unchanged.
