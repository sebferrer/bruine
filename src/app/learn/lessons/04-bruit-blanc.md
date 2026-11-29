# Le bruit blanc

Le bruit blanc est un signal au hasard dont la puissance est la même à toutes les fréquences. La recette tient en une ligne : pour chaque échantillon, on tire une valeur au hasard entre -1 et 1.

```
pour chaque échantillon :
    sortie = hasard entre -1 et 1
```

Ça donne toutes les fréquences à la fois. Une valeur qui change lentement fait une fréquence grave, une valeur qui change vite fait une fréquence aiguë. Comme chaque tirage ignore le précédent, toutes les vitesses de variation se valent, et aucune fréquence n'est favorisée.

::demo bruits couleurs=white onde=oui echelle=choix depart=lineaire

À l'écoute, c'est un « pschhh » assez agressif, celui d'une vieille télé qui ne capte rien, alors que le spectre est plat. L'impression d'aigu vient de l'oreille.

## L'oreille compte en octaves

Une **octave**, c'est un doublement de fréquence. L'oreille perçoit l'écart entre 100 et 200 Hz comme celui entre 1 000 et 2 000 Hz. En revanche, entre 10 000 et 10 100 Hz, on n'entend presque pas de différence, alors que c'est le même écart de 100 Hz qu'entre 100 et 200.

| Bande | Commence à | Largeur |
|---|---|---|
| 0 | 31,25 Hz | 31 Hz |
| 1 | 62,5 Hz | 62 Hz |
| 2 | 125 Hz | 125 Hz |
| 3 | 250 Hz | 250 Hz |
| 4 | 500 Hz | 500 Hz |
| 5 | 1 kHz | 1 000 Hz |
| 6 | 2 kHz | 2 000 Hz |
| 7 | 4 kHz | 4 000 Hz |
| 8 | 8 kHz | 8 000 Hz |
| 9 | 16 kHz | jusqu'à la limite |

Chaque octave contient deux fois plus de hertz que la précédente. Dans un bruit blanc, chaque hertz a la même puissance, donc chaque octave a deux fois plus d'énergie que celle d'en dessous. Les dernières octaves, les plus aiguës, écrasent le reste : voilà pourquoi le blanc siffle.

Dans la démo, compare les deux échelles. En linéaire, tout ce qui est sous 1 000 Hz tient dans une fine bande à gauche. C'est pourtant plus de la moitié des octaves que l'on entend.
