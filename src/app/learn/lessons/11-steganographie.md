# Un message dans le spectrogramme

La stéganographie, c'est l'art de cacher un message là où personne ne pense à regarder. Ici, dans un son.

On prend une police de caractères de 5 pixels de haut. Chaque ligne de pixels devient une bande de fréquences, chaque colonne un court instant. Quand un pixel est allumé, on joue la bande qui lui correspond, faite d'une vingtaine de sinusoïdes serrées pour qu'elle apparaisse comme un bloc plein. Quand il est éteint, on se tait.

::demo steganographie

À l'oreille, on n'entend qu'un souffle irrégulier. Sur le spectrogramme, le texte défile. Aphex Twin avait caché un visage de cette façon dans un morceau sorti en 1999.

Le prototype de l'article va plus loin : avec 25 bandes, il fait passer un QR code qu'un téléphone arrive à lire directement sur l'écran d'un analyseur de spectre.
