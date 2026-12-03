# ArtDex v1.1 TCG veri kaynakları

3 Aralık 2026 tarihinde TCGdex’in beş dildeki `/sets` ve `/cards` yanıtları ayrı ayrı kontrol edildi. **Kayıtlı set** sayısı set uç noktasından, **kart içeren set** ve **yayındaki kart** sayıları gerçekten döndürülen kart kayıtlarından gelir. **Görsel URL’si** sütunu, bir görsel adresi listelenen kartları sayar. Bu adreslerin her biri tek tek indirilmedi. Görseli olan her dilde en az bir gerçek WebP örneği HTTP 200 ile doğrulandı. Sayılara aynı kartın ayrı varyantları dahil değildir.

| Dil | API kodu | Kayıtlı set | Kart içeren set | Yayındaki kart | Görsel URL’si |
| --- | --- | ---: | ---: | ---: | ---: |
| İngilizce | `en` | 221 | 217 | 23.919 | 22.131 |
| Japonca | `ja` | 204 | 124 | 13.361 | 4.010 |
| Korece | `ko` | 95 | 3 | 239 | 0 |
| Basitleştirilmiş Çince | `zh-cn` | 57 | 8 | 877 | 0 |
| Geleneksel Çince | `zh-tw` | 98 | 83 | 7.436 | 2.146 |
| **Toplam** | | **675** | **435** | **45.832** | **28.287** |

[Set envanteri](tcg-coverage.json) tüm set adlarını, kodlarını, kaynakta ilan edilen adetleri ve gerçekten listelenen kartları dil bazında gösterir. Bu rapor tarihli bir anlık görüntüdür. Uygulama canlı TCGdex kataloğunu sayfalı olarak sorgular.

## Kullanım koşulları ve tarayıcı erişimi

| Kaynak | Dil kapsamı | CORS ve limitler | Lisans ve kullanım |
| --- | --- | --- | --- |
| **TCGdex REST v2 ve Assets CDN** | Beş dilde kart verisi doğrulandı. Görsel ve varyant kapsamı setlere göre değişiyor. | Beş dildeki JSON yanıtları ile İngilizce, Japonca ve Geleneksel Çince WebP örnekleri `Access-Control-Allow-Origin: *` döndürdü. Anahtar gerekmiyor. Sabit bir kota yayımlanmamış ve TCGdex tekrarlı isteklerin önbelleğe alınmasını istiyor. | Kaynak veritabanı MIT lisanslı. Kart çizimleri ilgili hak sahiplerine ait. Dış görseller uygulamaya gömülmeden kaynak CDN’den ihtiyaç anında alınır. |
| **Pokémon TCG API v2** | İngilizce kart örneği doğrulandı. İncelenen API ve veri deposunda Japonca, Korece ve iki Çince dilinde doğrulanmış katalog bulunamadı. | İngilizce kart JSON’u ve görsel örneği CORS için `*` döndürdü. Belgelere göre anahtarsız 1.000/gün ve 30/dakika, anahtarlı varsayılan 20.000/gün. Yeni kayıt kapalı ve API’nin kapanış tarihi 1 Mart 2027. | Geliştirici portalının kullanım koşulları geçerli. İncelenen veri deposunda açık bir lisans beyanı doğrulanamadı. Uygulama çalışma zamanında bu kaynağı kullanmıyor. |
| **Scrydex** | Belgelenen Pokémon kapsamı İngilizce ve Japonca. Korece ve iki Çince dilinde destek doğrulanmadı. | Anahtarsız Japonca örnek yanıtı HTTP 401 döndürdü ve CORS başlığı taşımıyordu. Yetkili CORS davranışı denenmedi. Plan kredileri ve belgelenen 100 istek/saniye sınırı var. | Hizmete kendi kullanım koşulları uygulanıyor. ArtDex’in anahtarsız statik dağıtımı TCGdex’i kullanıyor. |

- [TCGdex REST belgeleri](https://tcgdex.dev/rest), [API erişimi ve limitleri](https://tcgdex.dev/faq#are-there-rate-limits), [görsel biçimleri](https://tcgdex.dev/assets), [kapsam durumu](https://api.tcgdex.net/status), [MIT lisansı](tcgdex-license.txt).
- [Pokémon TCG API limitleri ve kapanış bildirimi](https://docs.pokemontcg.io/getting-started/rate-limits/), [kullanım koşulları](https://dev.pokemontcg.io/terms), [veri deposu](https://github.com/PokemonTCG/pokemon-tcg-data).
- [Scrydex dil kapsamı](https://scrydex.com/docs/pokemon/api-reference), [limitleri](https://scrydex.com/docs/getting-started/rate-limits), [kullanım koşulları](https://scrydex.com/terms).

## Katalog sınırları

Korece ve Basitleştirilmiş Çince için görüntü alanı boş geldi. Diğer dillerde de görsel alanı olmayan kartlar var. ArtDex bu satırlarda **Görsel yok** durumunu gösterir. Bir dil, set, kart veya baskı kaynakta eksikse **Manuel kart ekle** ile kaydedilebilir. TCGdex her fiziksel baskı için ayrı bir görsel sunmayabilir. Varyanta ait görsel yoksa kart numarasının kaynak görseli gösterilir. Varyant seçenekleri yalnızca karta özgü kaynak alanlarından oluşturulur.
