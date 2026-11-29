# Échantillonner

Un ordinateur ne sait pas garder une onde continue. Il relève sa valeur à intervalles réguliers et ne garde que ces relevés, les **échantillons**. C'est le principe du cinéma, qui montre 24 images par seconde pour donner l'illusion du mouvement.

Si on relève trop rarement, on rate des détails. Quatre relevés par seconde ne disent presque rien d'un son qui vibre des centaines de fois par seconde. Il faut donc aller vite. Le son numérique standard prend **44 100 échantillons par seconde**.

::demo echantillonnage

## La règle de Nyquist et Shannon

Pour retrouver une fréquence, il faut l'échantillonner au moins deux fois plus vite qu'elle. Pour couvrir l'audition jusqu'à 20 000 Hz, il faut donc au moins 40 000 relevés par seconde.

Si on ne respecte pas cette règle, le son ne disparaît pas, il se **replie**. Les relevés dessinent une autre onde, plus grave, qui n'existait pas. Essaie dans la démo : à 8 000 relevés par seconde, monte le son au-delà de 4 000 Hz et écoute-le redescendre.

## Pourquoi 44 100 et pas 40 000 ?

D'abord pour garder une marge : avant d'échantillonner, il faut filtrer tout ce qui dépasse 20 kHz, et un filtre ne coupe jamais net. Ensuite pour une histoire de vidéo. Les premiers enregistrements numériques étaient stockés sur des cassettes de magnétoscope, et 44 100 tombait juste avec le format européen (PAL) comme avec le format américain (NTSC).

Les téléphones, eux, travaillent souvent à 48 000 Hz.
