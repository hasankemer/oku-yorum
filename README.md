# OKU-YORUM

Okuma Takip, Değerlendirme ve Raporlama Platformu.

## Teknolojiler
- React + Vite
- Firebase Firestore
- Tailwind CSS
- Lucide React

## 1. Kurulum

```bash
npm install
```

## 2. Firebase ayarları

Proje kök dizinindeki `.env.example` dosyasını `.env` adıyla kopyalayın ve Firebase Console > Project settings > General > Your apps bölümündeki Web App yapılandırma değerlerini girin.

`.env` dosyası `.gitignore` içindedir; GitHub'a yüklenmez.

Gerekli değişkenler:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

## 3. Yerelde çalıştırma

```bash
npm run dev
```

## 4. Derleme

```bash
npm run build
```

## 5. GitHub'a yükleme

Bu klasörü GitHub'da yeni bir repository'ye yükleyin. Terminalden:

```bash
git init
git add .
git commit -m "OKU-YORUM ilk sürüm"
git branch -M main
git remote add origin https://github.com/KULLANICI_ADI/REPO_ADI.git
git push -u origin main
```

## 6. Vercel yayını

1. Vercel'de **Add New → Project** seçin.
2. GitHub deposunu içe aktarın.
3. Framework preset: **Vite** (otomatik algılanır).
4. Settings → Environment Variables bölümüne `.env` dosyasındaki altı Firebase değişkenini ekleyin.
5. Deploy edin.

## Önemli güvenlik notu

Bu uygulamanın mevcut kaynak kodunda kullanıcı parolaları Firestore `users` belgelerinde düz metin olarak karşılaştırılıyor. Bu, canlı kullanım için güvenli değildir. Gerçek kullanıcılarla kullanmadan önce Firebase Authentication ve Firestore Security Rules ile kimlik doğrulama/yetkilendirme yapılmalıdır. Ayrıca Firestore kurallarını herkese açık bırakmayın.

Bu paket, gönderdiğiniz React uygulama kodunu Vite proje yapısına yerleştirir. Firebase projenizin gerçek yapılandırma bilgileri paylaşılmadığı için `.env` dosyasını sizin doldurmanız gerekir.
