# Prompt: Website Penjualan Tiket Online (E-Ticket Event)

Buatkan aplikasi web **Penjualan Tiket Online (E-Ticket Event)** menggunakan **PHP Laravel (arsitektur MVC)**, tanpa fitur login/registrasi (guest checkout). Ikuti spesifikasi berikut secara lengkap dan konsisten.

## 1. Tech Stack
- Backend: Laravel 10+ (PHP 8.2+)
- Database: MySQL
- Frontend: Blade Template Engine + Tailwind CSS
- Tidak menggunakan Laravel Breeze/Jetstream/Fortify (tidak ada sistem login/register)
- Package tambahan: `simplesoftwareio/simple-qrcode` untuk generate QR code e-tiket

## 2. Struktur Database & Migration

Buat migration untuk tabel berikut, lengkap dengan foreign key dan constraint:

**categories**
- id, name (string), created_at, updated_at

**events**
- id, category_id (FK ke categories, onDelete cascade)
- name (string), description (text), event_date (date), location (string)
- image (string, nullable), created_at, updated_at

**tickets**
- id, event_id (FK ke events, onDelete cascade)
- type (string, misal: Reguler/VIP), price (decimal 10,2)
- quota (integer), sold (integer, default 0)
- created_at, updated_at

**transactions**
- id, kode_transaksi (string, unique)
- nama_pembeli (string), email (string), no_hp (string)
- total (decimal 10,2), status (enum: pending, paid, cancelled — default pending)
- created_at, updated_at

**transaction_details** (pivot, relasi N-M antara transactions dan tickets)
- id, transaction_id (FK), ticket_id (FK)
- qty (integer), subtotal (decimal 10,2)
- created_at, updated_at

## 3. Relasi Model (Eloquent)

- `Category` hasMany `Event` (relasi 1-M)
- `Event` belongsTo `Category`, hasMany `Ticket`
- `Ticket` belongsTo `Event`, hasMany `TransactionDetail`
- `Transaction` hasMany `TransactionDetail`, belongsToMany `Ticket` melalui `transaction_details` dengan pivot `qty` dan `subtotal` (relasi N-M — satu transaksi bisa berisi banyak jenis tiket sekaligus)
- `TransactionDetail` belongsTo `Transaction` dan `Ticket`

## 4. Logika Bisnis WAJIB — Pengecekan Kuota Tiket

Ini adalah bagian paling penting, implementasikan dengan tepat:

1. Setiap tiket punya `quota` (batas maksimal) dan `sold` (jumlah terjual). Sisa kuota = `quota - sold`.
2. Saat checkout, sebelum menyimpan transaksi:
   - Gunakan **Database Transaction** (`DB::transaction()`)
   - Kunci baris tiket dengan **`lockForUpdate()`** untuk mencegah race condition saat ada pembelian bersamaan
   - Bandingkan jumlah yang diminta user dengan sisa kuota
   - **Jika qty diminta melebihi sisa kuota → transaksi WAJIB ditolak** (throw exception, tampilkan pesan error, seluruh proses di-rollback otomatis)
   - Jika valid → simpan `transaction`, simpan setiap item ke `transaction_details`, lalu `increment('sold', qty)` pada tiket terkait
3. Tampilkan sisa kuota secara real-time di halaman detail event (misal: "Sisa 12 tiket"), dan badge **"Sold Out"** otomatis muncul jika `sold >= quota`.

Contoh logic controller checkout (jadikan acuan, sesuaikan penamaan variabel bila perlu):

```php
public function process(Request $request)
{
    $request->validate([
        'nama_pembeli' => 'required|string|max:100',
        'email'        => 'required|email',
        'no_hp'        => 'required|string|max:20',
        'items'        => 'required|array|min:1',
    ]);

    return DB::transaction(function () use ($request) {
        $transaction = Transaction::create([
            'kode_transaksi' => strtoupper(Str::random(8)),
            'nama_pembeli'   => $request->nama_pembeli,
            'email'          => $request->email,
            'no_hp'          => $request->no_hp,
            'status'         => 'pending',
            'total'          => 0,
        ]);

        $total = 0;
        foreach ($request->items as $item) {
            $ticket = Ticket::where('id', $item['ticket_id'])->lockForUpdate()->first();
            $sisaKuota = $ticket->quota - $ticket->sold;

            if ($item['qty'] > $sisaKuota) {
                throw new \Exception("Kuota tiket {$ticket->type} tidak cukup. Sisa: {$sisaKuota}");
            }

            $subtotal = $ticket->price * $item['qty'];
            TransactionDetail::create([
                'transaction_id' => $transaction->id,
                'ticket_id'      => $ticket->id,
                'qty'            => $item['qty'],
                'subtotal'       => $subtotal,
            ]);

            $ticket->increment('sold', $item['qty']);
            $total += $subtotal;
        }

        $transaction->update(['total' => $total]);
        session()->forget('cart');

        return redirect()->route('checkout.success', $transaction->kode_transaksi);
    });
}
```

## 5. Struktur Folder & Controller

```
app/Models/ -> Category, Event, Ticket, Transaction, TransactionDetail
app/Http/Controllers/
    Admin/CategoryController.php
    Admin/EventController.php
    Admin/TicketController.php
    Admin/DashboardController.php
    EventController.php          (halaman publik: index & show event)
    CartController.php           (simpan keranjang di session, bukan database)
    CheckoutController.php       (form isi data diri + proses cek kuota)
    TicketLookupController.php   (cek e-tiket via email + kode_transaksi, tanpa login)
resources/views/
    layouts/app.blade.php
    events/index.blade.php, events/show.blade.php
    cart/index.blade.php
    checkout/index.blade.php, checkout/success.blade.php
    lookup/index.blade.php, lookup/result.blade.php
    admin/dashboard.blade.php
    admin/categories/*, admin/events/*, admin/tickets/*
routes/web.php
```

## 6. Alur Aplikasi (Tanpa Login)

1. User membuka landing page → melihat daftar event per kategori
2. User membuka detail event → melihat jenis tiket, harga, dan sisa kuota
3. User memilih tiket & jumlah → masuk ke keranjang (disimpan di **session**, bukan database, karena tidak ada user login)
4. User checkout → mengisi **nama, email, no HP** langsung di form (bukan login)
5. Sistem menjalankan validasi kuota (lihat bagian 4)
6. Jika lolos → transaksi tersimpan dengan status `pending`, kode transaksi & e-tiket (QR code) dikirim/ditampilkan
7. User dapat mengecek ulang e-tiketnya kapan saja lewat halaman **"Cek Tiket Saya"** dengan memasukkan email + kode transaksi

## 7. Fitur Lengkap

**Sisi User (publik, tanpa akun):**
- Landing page dengan daftar event & filter kategori
- Halaman detail event (jadwal, lokasi, deskripsi, daftar tiket + sisa kuota real-time)
- Keranjang belanja berbasis session, mendukung banyak jenis tiket sekaligus
- Checkout dengan input data diri langsung
- Halaman sukses menampilkan kode transaksi & QR code e-tiket
- Halaman "Cek Tiket Saya" (input email + kode transaksi)

**Sisi Admin:**
- Dashboard ringkasan (total event, total tiket terjual, total pendapatan)
- CRUD kategori acara
- CRUD event & jadwal
- CRUD jenis tiket beserta pengaturan kuota
- Kelola & verifikasi status transaksi (pending → paid/cancelled)
- Laporan penjualan per event

Catatan: karena tidak ada sistem login, batasi akses halaman admin melalui middleware sederhana (misalnya cek IP, basic auth `.htaccess`, atau proteksi environment) — bukan sistem login user biasa.

## 8. Panduan Desain UI

- Gaya: modern, flat, clean (hindari gradient berlebihan), mirip platform tiket online populer
- Landing page: hero section dengan search bar, grid card event (gambar, judul, tanggal, harga mulai dari)
- Halaman detail event: layout 2 kolom — kiri deskripsi & info event, kanan sticky box pemilihan tiket dengan qty stepper per jenis tiket
- Tampilkan indikator kuota tiket secara visual (misal warna hijau jika kuota masih banyak, kuning/merah jika menipis <10%, badge "Sold Out" jika habis)
- Gunakan 1 warna primer untuk tombol CTA utama ("Beli Tiket", "Checkout")
- Responsive untuk mobile

## 9. Output yang Diharapkan

Bangun project Laravel lengkap dengan:
- Semua file migration di atas
- Model & relasi Eloquent lengkap
- Controller dengan logic pengecekan kuota yang benar (transaction + lockForUpdate)
- Routes di `routes/web.php`
- View Blade dasar dengan Tailwind CSS untuk semua halaman yang disebutkan
- Seeder contoh data (2-3 kategori, beberapa event, beberapa tiket dengan kuota bervariasi) untuk keperluan testing
