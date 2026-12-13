# Sports Dynasty stadyumu

Blender 4.3 ile üretildi. Saha 50 × 32 metre. Statik model saha, tribünler, kale direkleri ve çatı elemanlarını içerir. Oyuncular, canlı skor ve hareketler mobil oyun motorunda çalışır.

## Unreal Engine 5

1. Arşivi açın. DynastyArena.fbx ile import_unreal.py aynı klasörde kalsın.
2. Projede Python Editor Script Plugin ve Editor Scripting Utilities eklentilerini etkinleştirin. Editörü yeniden başlatın.
3. Araçlar menüsünden Python betiği çalıştırma seçeneğiyle import_unreal.py dosyasını seçin. Betik mevcut DynastyArena modelinin üzerine yazmaz.
4. Content Browser içinde SportsDynasty klasöründeki DynastyArena modelini sahneye sürükleyin. Konumu sıfırlayın ve ölçeği 1 tutun. Çarpışma geometrisi otomatik oluşturulmaz.

Editörde çalıştırma henüz doğrulanmadı. FBX içe aktarma ayarları sürüme göre değişebilir. Gerektiğinde FBX dosyasını statik model olarak Combine Meshes seçeneğiyle elle içe aktarın.

## Yeniden üretim

```sh
blender -b -t 2 -P stadium.py -- out
```

Çıktı klasöründe Blender projesi, FBX, GLB ve mobil sahne için canopy.js oluşur. Mobil çatı geometrisini güncellemek için canopy.js dosyasını online/mobile/scripts içine kopyalayın ve mobil sahne paketini yeniden oluşturun.

## Ayrı stadyum projesi

Arşivin tamamını aynı dizine çıkartın. Unreal Engine 5.4 ile StadiumPreview/StadiumPreview.uproject dosyasını açın. İlk açılışta editör betiği FBX modelini yükler, iki ışık ve üç kamera ekler, Academy haritasını oluşturur. Sonraki açılışlarda kayıtlı haritayı yükler. Bu proje yalnızca stadyum önizlemesi içindir. Android uygulaması kendi mobil motorunu kullanır. Editör testi yapılmadı.

Kaynak depodan aynı paketi oluşturmak için model üretiminden sonra şu komutu çalıştırın.

```sh
python package_preview.py out SportsDynasty-UE5.zip
```
