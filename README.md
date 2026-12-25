# Okey Masası: kendi siteni açma

Bu sürümde arkadaşların hesap açmadan, sadece linkle girer.

## Bilgisayarında dene
1. Node.js kurulu olsun (18 veya üstü).
2. Bu klasörü VS Code'da aç, terminale yaz: `npm install` ve sonra `npm start`
3. Tarayıcıda aç: http://localhost:3000

Bu adres yalnızca senin bilgisayarında açılır. Arkadaşların için aşağıdaki adım gerekir.

## İnternete koy
Node.js çalıştıran ve WebSocket destekleyen bir barındırma servisi kullan (örneğin Render).
1. Bu klasörün içindekileri yeni bir GitHub deposuna yükle (`node_modules` hariç).
2. Serviste yeni bir "Web Service" aç ve depoyu seç.
3. Build komutu: `npm install`, Start komutu: `npm start`
4. Verilen https adresini aç, masa kur, "Davet linkini kopyala" ile linki gönder.

Site https olmalı; düz http adresinde online oyun çalışmaz (localhost hariç).
