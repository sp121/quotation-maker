# Streamline Automation · Quotation Maker

Internal tool for preparing Streamline Automation quotations.
Live at <https://sp121.github.io/quotation-maker/>

1. Fill in the client and add services. Start typing a description to pick from our service list
   (ERP implementation, app development, AMC, …).
2. The A4 quotation preview updates as you type.
3. Click **Download PDF**.

## Company details

Everything printed in the quotation header (name, logo, email, website, phone, address, GSTIN,
bank details), the quotation number prefix (`SLA-QT-`), default terms and the service list live in
**[firm.js](firm.js)**. Edit that file and push to update the tool for everyone.
The **⚙️ Company** button can override these on one device.

## Features

GST (CGST + SGST / IGST), simple tax or no tax, per-item and overall discount, other charges,
round-off, amount in words (Indian lakh/crore format for ₹), saved quotations, reusable clients
and services, and backup/restore.

Quotations are stored in the browser of the device that made them (localStorage). Use
**Saved → Backup all data** to keep a copy or move them to another device.

Fonts: Inter, Playfair Display, Noto Sans (SIL Open Font License). PDF: jsPDF + jsPDF-AutoTable.

© Streamline Automation · <https://streamlineautomation.in/>
