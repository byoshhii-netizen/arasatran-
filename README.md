# Arasatranç Online

## Railway dağıtımı

1. Railway projesine bir PostgreSQL servisi ekleyin.
2. Bu uygulamayı ayrı servis olarak ekleyin ve **Root Directory** değerini `/ARASATRANÇ` yapın.
3. Uygulama servisine `DATABASE_URL` değişkenini PostgreSQL servisinin `DATABASE_URL` değerine bağlayın.
4. En az 32 karakterlik rastgele bir `SESSION_SECRET` ekleyin.
5. Dağıtımı başlatın. Servis açılışta tabloları oluşturur; `/healthz` PostgreSQL bağlantısını da kontrol eder.
6. İsteğe bağlı güç kodu için `POWER_UP_CODE` değişkenini ekleyin. Değer kaynak koda yazılmaz.

Socket.IO aynı Railway servisi ve alan adı üzerinden çalışır. Railway yatay ölçekleme açılırsa, Socket.IO için ortak bir mesaj kuyruğu/adaptörü eklenmeden tek replika kullanın.

Yerelde çalıştırmak için Node.js 20+ ve PostgreSQL gerekir:

```powershell
$env:DATABASE_URL = "postgresql://..."
$env:SESSION_SECRET = "yerel-gelistirme-icin-en-az-32-karakter"
npm ci
npm start
```

Tarayıcıdan `http://localhost:3000` adresini açın. Davet bağlantısı veya 6 karakterli kodla çevrimiçi oyuna katılabilirsiniz. Oyunlar PostgreSQL'de saklanır ve Socket.IO ile canlı güncellenir.

Çevrimiçi Süper Güç ve Yılbaşı oyunlarında, sayfanın altındaki `•` düğmesine `POWER_UP_CODE` değerini giren her oyuncu o oyun/rengi için bir kez üç vezir alır. Bu vezirlerin özel güçleri enerji harcamaz; kod gizli bir Railway değişkeninde tutulmalıdır.
