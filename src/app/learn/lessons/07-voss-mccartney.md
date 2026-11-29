# L'algorithme de Voss-McCartney

On additionne plusieurs sources de hasard qui ne changent pas au même rythme. Une source qui change à chaque échantillon apporte des aigus. Une source qui ne change que tous les mille échantillons n'apporte que des graves. Si chaque source dure deux fois plus longtemps que la précédente, chacune couvre une octave de plus vers le grave, et l'ensemble suit la pente du rose.

L'article utilise 16 rangées. La rangée 0 change à chaque échantillon, la rangée 1 tous les 2, la rangée 2 tous les 4, et ainsi de suite jusqu'à la rangée 15, qui ne change que tous les 32 768 échantillons. Dix rangées suffiraient pour l'audible, les suivantes prolongent la pente vers les très basses fréquences. Sous la rangée la plus lente, le spectre redevient plat.

::demo voss

## L'astuce du compteur

Tirer à nouveau les 16 valeurs à chaque échantillon serait du gâchis, puisque la plupart ne changent pas. On garde la somme des rangées, et à chaque pas on ne remplace qu'une rangée (en plus de la rangée 0) : on retire son ancienne valeur de la somme, on ajoute la nouvelle. Pour savoir laquelle, on compte les zéros à droite d'un compteur écrit en binaire. Un compteur impair n'en a aucun, il touche la rangée 1. Un multiple de 2 qui n'est pas multiple de 4 en a un, il touche la rangée 2. Et ainsi de suite.

```
à chaque échantillon :
    rangée 0 = hasard
    compteur = compteur + 1
    j = (zéros à droite du compteur) + 1
    rangée j = hasard
    sortie = somme des 16 rangées / 16
```

À l'écoute, c'est bien du rose, avec un reste de grain. Il y a encore beaucoup d'énergie dans les aigus, là où l'oreille est la plus sensible (vers 2 000 à 5 000 Hz), et les rangées qui sautent d'un coup d'une valeur à l'autre laissent de petites marches.
