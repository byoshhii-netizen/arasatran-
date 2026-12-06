# Arasatranç Online

## Railway dağıtımı

1. Railway projesine bir PostgreSQL servisi ekleyin.
2. Bu uygulamayı ayrı servis olarak ekleyin ve **Root Directory** değerini `/ARASATRANÇ` yapın.
3. Uygulama servisine `DATABASE_URL` değişkenini PostgreSQL servisinin `DATABASE_URL` değerine bağlayın.
4. En az 32 karakterlik rastgele bir `SESSION_SECRET` ekleyin.
5. Dağıtımı başlatın. Servis açılışta tabloları oluşturur; `/healthz` PostgreSQL bağlantısını da kontrol eder.

Socket.IO aynı Railway servisi ve alan adı üzerinden çalışır. Railway yatay ölçekleme açılırsa, Socket.IO için ortak bir mesaj kuyruğu/adaptörü eklenmeden tek replika kullanın.

Yerelde çalıştırmak için Node.js 20+ ve PostgreSQL gerekir:

```powershell
$env:DATABASE_URL = "postgresql://..."
$env:SESSION_SECRET = "yerel-gelistirme-icin-en-az-32-karakter"
npm ci
npm start
```

Tarayıcıdan `http://localhost:3000` adresini açın. Oda oluşturulduğunda 6 karakterli kod ve doğrudan davet bağlantısı paylaşılabilir. Oyunlar PostgreSQL'de saklanır; canlı hamle ve lobi güncellemeleri Socket.IO ile iletilir.

Çevrimiçi hamleler sunucuda aynı oyun kuralları motoruyla doğrulanır; istemciden gelen oyun sonucu kabul edilmez. Geçersiz hamle veya eski hile tokenı gönderilirse oyun sonlandırılır, rakip galip sayılır ve iki oyuncuya da “Birisi hile yapmıştır.” bildirimi gösterilir.
