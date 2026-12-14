# Rental Management System (RentalHub) — संपूर्ण प्रोजेक्ट मार्गदर्शक (मराठी)

हा दस्तऐवज संपूर्ण प्रोजेक्ट कसा काम करतो, **Next.js (Frontend)** आणि **NestJS + MongoDB (Backend)** यांच्यात डेटा कसा प्रवास करतो, आणि प्रत्येक फोल्डर/फाइलचे काम काय आहे हे सोप्या मराठीत समजावून सांगतो.

---

## 1. प्रोजेक्टची एकूण रचना (Architecture Overview)

हा प्रोजेक्ट दोन मुख्य भागांमध्ये विभागलेला आहे:

1. **Frontend (`app/`, `components/`, `lib/`)**:
   - **Next.js (App Router)** + **React** + **TypeScript** + **Tailwind CSS** वापरून बनवलेला आहे.
   - वापरकर्त्याला (Admin आणि Tenant) दिसणारा UI, Forms, Tables, Charts येथे असतात.
2. **Backend (`backend/src/`)**:
   - **NestJS** + **MongoDB (Mongoose)** वापरून बनवलेला आहे.
   - सर्व APIs, Login/Authentication (JWT), डेटा Validation (DTO / Zod), आणि Database मध्ये डेटा Save/Read करण्याचे काम येथे होते.

---

## 2. Next.js कसे काम करते? (Frontend Workflow)

Next.js मध्ये **App Router** वापरला आहे, म्हणजे `app/` फोल्डरमधील प्रत्येक फोल्डर हे एक URL Route असते:

- `app/login/page.tsx` → `/login` (Admin Login पेज)
- `app/tenant-login/page.tsx` → `/tenant-login` (Tenant Login आणि Registration पेज)
- `app/(admin)/dashboard/page.tsx` → `/dashboard` (Admin Dashboard)
- `app/(admin)/properties/page.tsx` → `/properties` (Properties आणि Units व्यवस्थापन)
- `app/(admin)/tenants/page.tsx` → `/tenants` (Tenants यादी आणि व्यवस्थापन)
- `app/(admin)/rent-payments/page.tsx` → `/rent-payments` (Rent Payments आणि Receipts)
- `app/(admin)/tenant-requests/page.tsx` → `/tenant-requests` (नवीन Tenant विनंत्या Approve/Reject करणे)
- `app/(admin)/admins/page.tsx` → `/admins` (Admin वापरकर्ते तयार करणे/पाहणे)
- `app/(admin)/settings/page.tsx` → `/settings` (कंपनी/बँक सेटिंग्ज आणि Password बदलणे)
- `app/tenant-dashboard/page.tsx` → `/tenant-dashboard` (Tenant चा स्वतःचा Dashboard)

### Layouts (`layout.tsx` आणि `*LayoutClient.tsx`):
- `app/(admin)/layout.tsx` आणि `components/layout/AdminLayoutClient.tsx`:
  - Admin पानांवर डावीकडे **Sidebar** आणि वर **Header** दाखवते.
  - `localStorage` मधून `access_token` आणि `user.role` तपासते. जर वापरकर्ता logged-in नसेल तर `/login` वर पाठवते, आणि जर `tenant` असेल तर `/tenant-dashboard` वर पाठवते.
- `app/tenant-dashboard/TenantDashboardLayoutClient.tsx`:
  - Tenant पानांसाठी Authentication तपासते; जर `admin` असेल तर `/dashboard` वर पाठवते.

---

## 3. डेटा कुठून कुठे आणि कसा जातो? (End-to-End Data Flow)

जेव्हा वापरकर्ता एखादे बटण दाबतो किंवा पेज उघडतो, तेव्हा डेटा खालील टप्प्यांतून जातो:

```text
[1. React Page / Component]
        │  (उदा. TenantPaymentForm.tsx किंवा dashboard/page.tsx)
        ▼
[2. lib/api-client.ts (api.get / api.post / api.patch / api.delete)]
        │  - localStorage मधून JWT `access_token` घेतो
        │  - Header मध्ये `Authorization: Bearer <token>` जोडतो
        │  - Backend URL (`http://localhost:3001/trishul/...`) वर HTTP Request पाठवतो
        ▼
[3. NestJS Controller (`backend/src/*/*.controller.ts`)]
        │  - Request स्वीकारतो (उदा. @Get(), @Post(), @Patch(), @Delete())
        │  - JwtAuthGuard द्वारे Token वैध आहे का तपासतो
        ▼
[4. DTO / Zod Validation (`backend/src/*/dto/*.ts`)]
        │  - आलेला डेटा बरोबर आहे का तपासतो (उदा. email, amount > 0, minLength)
        │  - चूक असल्यास `400 Bad Request` (Validation failed) परत पाठवतो
        ▼
[5. NestJS Service (`backend/src/*/*.service.ts`)]
        │  - Business Logic चालवतो (उदा. password hash करणे, receiptNo तयार करणे)
        │  - Mongoose Model वापरून MongoDB ला query पाठवतो
        ▼
[6. Mongoose Schema & MongoDB (`backend/src/*/schemas/*.schema.ts`)]
        │  - MongoDB मध्ये डेटा Save / Update / Find / Delete करतो
        ▼
[7. Response परत Frontend कडे]
        │  - JSON डेटा परत `api-client.ts` कडे येतो
        │  - React State (`useState` / Zustand Store) update होते
        │  - UI (Table, Cards, Modal) आपोआप नवीन डेटा दाखवतो
```

---

## 4. Table कसा तयार होतो? (How Tables Work)

उदा. **Rent Payments Table** (`app/(admin)/rent-payments/page.tsx`) किंवा **Tenants Table**:

1. **Data Fetching**: पेज लोड होताच `useEffect` मधून `api.get("/rent-payments")` कॉल होतो आणि सर्व रेकॉर्ड्स `payments` नावाच्या React state (`useState([])`) मध्ये साठवले जातात.
2. **Filtering & Searching**: वापरकर्त्याने Search box मध्ये टाइप केले किंवा Status filter (Paid / Pending / Overdue) निवडला की `useMemo` वापरून `payments` मधून फक्त जुळणारे रेकॉर्ड्स वेगळे काढले जातात.
3. **Rendering Rows**: `filteredPayments.map((payment) => ( <tr> ... </tr> ))` वापरून प्रत्येक payment साठी एक Table Row (`<tr>`) तयार केली जाते.
4. **Actions**: प्रत्येक ओळीवर **View Receipt**, **Mark Paid**, किंवा **Delete** बटणे असतात. त्यावर क्लिक केल्यास संबंधित API (`PATCH` किंवा `DELETE`) कॉल होतो आणि Table पुन्हा refresh होतो.

---

## 5. DTO, Schema, Controller आणि Service म्हणजे काय?

Backend मधील प्रत्येक मॉड्यूल (उदा. `auth`, `tenants`, `properties`, `rent-payments`, `users`, `settings`) मध्ये ४ मुख्य फाइल्स असतात:

1. **DTO / Schema Validation (`*.dto.ts` किंवा `*.schema.ts` in `dto/`)**:
   - **DTO = Data Transfer Object**.
   - Frontend कडून येणारा डेटा कसा असावा याचे नियम येथे असतात (उदा. `amount` हा positive number असावा, `password` किमान 6 अक्षरांचा असावा).
   - चुकीचा डेटा थेट Database मध्ये जाऊ नये म्हणून DTO पहिली सुरक्षा भिंत (validation layer) म्हणून काम करतो.
2. **Controller (`*.controller.ts`)**:
   - हा API चे प्रवेशद्वार (Entry Point) असतो.
   - कोणता URL (`@Controller('rent-payments')`) आणि कोणती HTTP method (`@Get`, `@Post`, `@Patch`, `@Delete`) कोणत्या function ला जोडायची हे येथे ठरवले जाते.
3. **Service (`*.service.ts`)**:
   - येथे मुख्य Business Logic लिहिलेले असते (उदा. नवीन Receipt Number `REC-2026-001` तयार करणे, Password `bcrypt` ने hash करणे, किंवा Tenant approve झाल्यावर User active करणे).
4. **Mongoose Schema (`schemas/*.schema.ts`)**:
   - MongoDB मधील Collection ची रचना (Fields, Types, Required, Default values) येथे ठरवली जाते.

---

## 6. महत्त्वाचे Workflows

### A. Login & Authentication Workflow
1. वापरकर्ता `/login` (Admin) किंवा `/tenant-login` (Tenant) वर Email आणि Password टाकतो.
2. `POST /auth/login` वर request जाते → `LoginDto` (किमान 6 अक्षरे password) तपासते.
3. `AuthService.login()` MongoDB मधून User शोधतो, `bcrypt.compare()` ने password तपासतो, आणि **JWT Token (`access_token`)** तयार करून परत पाठवतो.
4. Frontend हा `access_token` आणि `user` माहिती `localStorage` मध्ये साठवतो. त्यानंतरच्या प्रत्येक API request सोबत हा Token जातो.

### B. Tenant Registration & Approval Workflow
1. नवीन Tenant `/tenant-login` वरून Register करतो (`POST /auth/register-tenant`).
2. Backend मध्ये `User` (`isActive: false`) आणि `Tenant` (`approvalStatus: 'pending'`) तयार होतात.
3. Admin `/tenant-requests` पेजवर जाऊन **Approve** करतो (`PATCH /tenants/:id/approve`), ज्यामुळे Tenant ला login करण्याची परवानगी मिळते.

### C. Rent Payment Workflow (Online & Cash)
1. Tenant `/tenant-dashboard` वर `TenantPaymentForm.tsx` वापरून भाडे भरतो:
   - **Amount**: भाड्याची रक्कम exact असते (कमी किंवा जास्त नाही).
   - **Cash**: `paymentMethod: "Cash"`, `status: "Pending"`.
   - **Online**: `paymentMethod: "UPI"`, **Transaction ID / UTR** (`reference`) आणि **Payment Screenshot** (`receiptImage`) आवश्यक असते.
2. `POST /rent-payments` द्वारे डेटा MongoDB मध्ये `Pending` स्थितीत save होतो.
3. Admin `/rent-payments` वर जाऊन Receipt Modal मध्ये **Payment Mode**, **Transaction ID**, आणि **Payment Screenshot** पाहतो आणि **Mark Paid** वर क्लिक करून पेमेंट पूर्ण करतो.
