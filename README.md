# ArtDex

National Pokédex #0001–#1025 kapsamındaki türler için Türkçe, kişisel Pokémon TCG koleksiyon takibi. Bir Pokémon kartına dokunarak o türü koleksiyona ekleyebilir, tekrar dokunarak çıkarabilirsiniz.

## Windows kurulumu

Node.js 22.12 veya daha yeni bir sürüm ve npm gerekir. Proje klasöründe PowerShell açın.

```powershell
npm.cmd ci
npm.cmd run dev
```

Vite’ın terminalde gösterdiği yerel adresi tarayıcıda açın. Bağımlılıklar kurulduktan sonra katalog için internet bağlantısı gerekmez.

Bu çalışma alanında npm yerel olarak da kurulu. `npm.cmd` komutu bulunamazsa mevcut kurulumu `node .tools/npm/bin/npm-cli.js run dev` ile başlatabilirsiniz. Diğer npm komutları için de `npm.cmd` yerine aynı npm CLI yolunu kullanabilirsiniz.

## GitHub Pages yayını

1. Proje dosyalarını GitHub deponuza ekleyin. `src/data/pokemon.json`, `public/artwork/`, `public/icons/` ve `.github/workflows/pages.yml` depoda bulunmalı.
2. Depo ayarlarında **Settings → Pages → Build and deployment → Source** için **GitHub Actions** seçin.
3. **Actions → ArtDex GitHub Pages → Run workflow** ile ilk yayını başlatın. `main` dalına yapılan sonraki gönderimler yayını otomatik günceller. Varsayılan dalınız farklıysa iş akışındaki dal adını uyarlayın.
4. Yayın tamamlanınca [ArtDex’i iPhone’da açın](https://garfish177.github.io/ARTDEX/). Üretim paketi ve service worker kapsamı, büyük harfli `/ARTDEX/` yolunu kullanır.

GitHub Actions, yerel kataloğu ve görselleri doğrular, ardından derlenen `dist/` klasörünü yayımlar. Kişisel koleksiyon verileri cihazda saklanır. [GitHub Pages yayın ayarları](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## iPhone’a kurulum

Yayının HTTPS adresini Safari’de açın. **Paylaş → Ana Ekrana Ekle** menüsünden **Web Uygulaması Olarak Aç** seçeneğini etkinleştirip uygulamayı ekleyin. [Apple kurulum adımları](https://support.apple.com/en-my/guide/iphone/iphea86e5236/27/ios/27)

ArtDex’i ana ekrandan ilk kez internet bağlantısıyla açın. **Çevrimdışı kullanıma hazır.** bildirimi, uygulama dosyalarının ve 1.025 görselin tamamı önbelleğe alındığında görünür. Ardından uygulamayı uçak modunda açıp arama yapabilir, görselleri görebilir ve koleksiyonunuzu düzenleyebilirsiniz.

Ana ekrandaki mevcut ArtDex kurulumunuz aynı adresten güncellenir. v1.0’dan v1.1’e ilk geçişte, güncelleme arka planda hazırlandıktan sonra uygulamayı ana ekrandan yeniden açın. Sonraki sürümler uygulama açıkken hazır olursa **Yeni sürüm hazır → Güncelle** ile yeni sürümü açabilirsiniz. Koleksiyon ve tema tercihleri aynı adresteki yerel kayıtlardan yüklenir.

## Production önizlemesi

```powershell
npm.cmd run build
npm.cmd run preview
```

Windows’ta terminalde gösterilen `/ARTDEX/` ile biten localhost adresini açın.

## Koleksiyon ve yedekler

- İsimle veya `25`, `0025`, `#0025` biçimlerinde tam Pokédex numarasıyla arayın. Nesil ve sahiplik filtrelerini birlikte kullanabilirsiniz.
- **Yedekle** bir ArtDex JSON dosyası oluşturur. Ana ekrandan açılan ArtDex, iPhone dosya paylaşımını destekliyorsa paylaşım menüsünde **Dosyalara Kaydet** ile **iPhone’umda** konumunu seçebilirsiniz. Safari’de dosyayı indirmelerden alın.
- **Geri yükle** ile Dosyalar’dan bir JSON yedeği seçin. ArtDex dosyayı doğrular ve onayınızdan sonra mevcut koleksiyonun yerine yedeği kaydeder.
- Koleksiyon ve seçilen tema tarayıcının yerel depolamasında saklanır. ArtDex, destekleyen tarayıcılarda ilk koleksiyon değişikliğinde kalıcı depolama izni ister. Yeni cihaz, adres veya ana ekran kurulumuna geçerken koleksiyonu JSON yedeğiyle taşıyabilirsiniz. [WebKit depolama davranışı](https://webkit.org/blog/14403/updates-to-storage-policy/)

## TCG koleksiyonum · v1.1

Alt menüdeki **TCG Koleksiyonum** bölümünde TCGdex kartlarını arayabilir ve 24’lü sayfalara göz atabilirsiniz. Görsele dokunmak o satırdaki kart kaydını işaretler veya kaldırır. **Ayrıntılar** ekranında dil, set, nadirlik, National Pokédex bilgisi, mevcut varyantlar ve adet kontrolleri bulunur. Set ilerlemesi aynı set numarasının varyantlarını bir kez sayar. Benzersiz kart sayısı dil ve varyantları ayrı sayar.

**Manuel kart ekle**, kaynakta yer almayan kart ve baskıları kendi fotoğrafınızla kaydeder. Kartlar ve fotoğraflar cihazdaki ayrı `artdex-tcg` IndexedDB veritabanında tutulur. Kaydedilen kartlar internet bağlantısı olmadan açılabilir. Daha önce yüklenen katalog sorguları önbellekten açılır. Yeni katalog sorguları bağlantı gerektirir.

ArtDex yedeği ana sayfadaki **Yedekle** ve **Geri yükle** düğmelerini kullanmaya devam eder. **TCG ve birleşik yedekler** bölümünden ayrı TCG veya her iki koleksiyonu içeren birleşik JSON hazırlanabilir. **Dosyayı kaydet** iPhone’da paylaşım menüsünü açabilir. TCG ve birleşik geri yükleme, farklı kayıtların birleşimini ve aynı TCG kartında yüksek olan adedi kullanır. Manuel fotoğraflar yedeğe dahildir. Kaynak görselleri URL olarak kaydedilir ve başka cihazda ilk kez bağlantıyla yüklenir.

[Kart kaynakları, dil kapsamı ve set envanteri](docs/tcg-sources.md)

## PokéAPI verileri

Katalog, [PokéAPI kaynak deposundaki tür ve yerelleştirilmiş ad tablolarından](https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv) üretilen `src/data/pokemon.json` dosyasını kullanır. İngilizce adlar ve nesiller bu tablolardan gelir. Renkli [official artwork görselleri](https://github.com/PokeAPI/sprites/tree/master/sprites/pokemon/other/official-artwork) en fazla 256 piksele küçültülerek saydam WebP olarak `public/artwork/` altında tutulur. Tarayıcı veriler için PokéAPI’ye istek göndermez. Pokémon adları ve görselleri ilgili hak sahiplerine aittir.

```powershell
npm.cmd run verify:data
npm.cmd run sync:data
npm.cmd run generate:icons
```

`verify:data` 1.025 kaydın tam sırasını, nesil aralıklarını, adların benzersizliğini ve 1.025 WebP dosyasının okunabilirliğini, boyutunu ve içerik bütünlüğünü denetler. `sync:data` PokéAPI kaynaklarını kullanır ve yerelde eksik olan görselleri indirir. `generate:icons` ArtDex’in PNG uygulama simgelerini kaynak SVG’den yeniden üretir. Kurulumda hazır katalog, görseller ve simgeler kullanılır.

## Test

```powershell
npx.cmd playwright install chromium webkit
npm.cmd run build
npm.cmd test
```

Playwright, production derlemesini GitHub Pages ile aynı `/ARTDEX/` alt dizininde Chromium ve iPhone 13 ölçülerindeki WebKit ile test eder. Testler koleksiyon özelliklerini, yedeklemeyi, standalone paylaşım akışını, manifesti, simgeleri, tüm görsellerin önbelleğe alınmasını, çevrimdışı kullanımı ve sürüm geçişinde kayıtların korunmasını kapsar. iPhone paylaşım paneli otomasyonda taklit edilir. Gerçek cihazda ana ekrana ekledikten sonra **Dosyalara Kaydet**, geri yükleme ve uçak modunda yeniden açma adımlarını deneyebilirsiniz.

Bu çalışma alanına indirilmiş test tarayıcılarını yeniden kullanmak için testten önce `$env:PLAYWRIGHT_BROWSERS_PATH = (Resolve-Path .tools/browsers).Path` komutunu çalıştırın.
