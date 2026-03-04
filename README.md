# Xpire

**Xpire** (formerly WarrantyVault / Warranty Reminder) is a cross-platform mobile application that helps you organize and track the warranties of your purchased products. With built-in AI intelligence and family sharing, Xpire makes it easy to keep track of receipts, get notified before warranties expire, and even automatically draft support claim emails.

## 📱 Features

- **Smart Dashboard**: Instantly view the status of all your products grouped by warranty status (active, expiring soon, expired).
- **AI Receipt Scanning**: Snap a photo or upload an invoice, and Xpire extracts the product details, purchase date, and seller info automatically using Google Document AI.
- **Family Sharing**: Create a family group to share important appliance and gadget warranties with your household members.
- **Brand Support Intelligence**: Automatically fetches official customer care numbers, support email addresses, and websites for configured brands using Gemini AI.
- **Automated Claim Emails**: Tap a button to have Gemini compose a professional, context-aware warranty claim email to the brand's support team, pre-filled with your product details and user profile info.
- **Service Center Locator**: Finds nearby authorized service centers based on your device's location using the Google Places API.
- **Smart Notifications**: Push notifications remind you 30 days, 7 days, and on the exact day your warranty is about to expire.
- **Document Vault**: Safely store your original purchase invoices and warranty cards in the cloud for easy access when needed.

## 🛠 Tech Stack

### Frontend (Client)
- **Framework**: React Native with [Expo](https://expo.dev/)
- **Navigation**: React Navigation
- **Styling/UI**: Custom Vanilla CSS / Stylesheets, Lucide React Native Icons
- **Date Handling**: `date-fns`
- **State/Auth**: Firebase Auth, Firestore
- **Hardware Integration**: Expo Camera, Image Picker, Notifications, Location

### Backend (Server)
- **Environment**: Node.js & Express
- **AI / Extractor Services**: 
  - `firebase-admin` (Authentication and Firestore Rules)
  - `@google/generative-ai` (Gemini integration for brand support & claim emails)
  - `@google-cloud/documentai` (OCR receipt parsing)
- **Location Services**: `@googlemaps/google-maps-services-js` (Nearby service centers)
- **Email Delivery**: `nodemailer` (For sending Family group invitations emails)

## 🗂 Project Structure

The repository is structured as a monorepo consisting of two main parts:

- `/client` - The Expo React Native application. Contains all UI screens, navigation, and frontend services.
- `/server` - The Node.js Express backend. Contains protected routes for AI processing, Document AI parsing, and email-sending pipelines.

## 🚀 Getting Started

### Prerequisites
- Node.js (v18+)
- Expo CLI (`npm install -g expo-cli`)
- Firebase Account (with Firestore and Storage initialized)
- Google Cloud Project (with Document AI, Places API, and Gemini API enabled)

### Backend Setup
1. Navigate to the server folder: `cd server`
2. Install dependencies: `npm install`
3. Rename `.env.example` to `.env` and fill in your secrets:
   - `GEMINI_API_KEY`
   - `GOOGLE_MAPS_API_KEY`
   - `SMTP_...` (for sending invite emails)
   - Firebase Service Account details
4. Run the development server:
   ```bash
   npm run dev
   ```

### Frontend Setup
1. Navigate to the client folder: `cd client`
2. Install dependencies: `npm install`
3. Set your environment variables (e.g., in a `.env` file):
   - `EXPO_PUBLIC_BACKEND_URL=http://your-local-ip:3000`
   - Firebase client config variables
4. Start the Expo development server:
   ```bash
   npx expo start
   ```
5. Scan the QR code using the Expo Go app on your phone, or run the app on an emulator.

## 🛡 Security
All sensitive AI and parsing routes in the backend are secured via Firebase ID token verification. The client must attach the authenticated user's token in the `Authorization: Bearer <token>` header to access these features.

## 📄 License
This project is licensed under the MIT License.
