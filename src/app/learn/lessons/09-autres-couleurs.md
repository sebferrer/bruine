# Les autres couleurs

Les noms viennent de la lumière. Une lumière blanche contient toutes les couleurs à parts égales. Le rose penche vers le rouge, c'est-à-dire vers les basses fréquences.

| Couleur | Pente | À l'oreille |
|---|---|---|
| Blanc | 0 dB par octave | la télé qui neige |
| Rose | -3 dB par octave | une mer calme |
| Brun (ou rouge) | -6 dB par octave | un orage au loin |
| Bleu | +3 dB par octave | un jet de vapeur |
| Violet | +6 dB par octave | un spray, tout près |
| Gris | suit l'oreille | un souffle bien égal |

## Le brun, une marche au hasard

Le bruit brun doit son nom au botaniste Robert Brown et au mouvement brownien, pas à la couleur. Pour le fabriquer, au lieu de tirer chaque échantillon au hasard, on part du précédent et on fait un petit pas au hasard. C'est une **marche aléatoire**.

```
valeur = valeur + hasard entre -1 et 1 × 0,02
valeur = bornée entre -1 et 1
```

::demo marche

Le défaut de cette version, celle de l'article, se voit tout de suite. La marche finit par buter contre une borne et y reste collée un moment. Le son perd alors ses graves par à-coups. Une autre méthode est l'**intégrateur à fuite** : la marche est rappelée doucement vers zéro, puis un filtre retire ce qui reste de composante continue.

## Bleu et violet

Ce sont les miroirs du rose et du brun. Le plus simple est de dériver : prendre la différence entre deux échantillons successifs relève les aigus de 6 dB par octave. Dérivé, le blanc devient violet et le rose devient bleu. Ce sont des sons très aigus, rarement agréables seuls. Mélangés en petite quantité, ils éclaircissent un mélange trop sourd.

## Le gris

Le gris part de l'idée inverse : plutôt qu'un spectre plat, un son qui *paraît* plat. On corrige le blanc avec une **courbe d'égale sonie** (la norme ISO 226), qui indique quel niveau doit avoir un son pur, à chaque fréquence, pour paraître aussi fort qu'un son de 1 000 Hz. L'oreille est très sensible vers 3 000 ou 4 000 Hz et beaucoup moins dans les graves : le gris creuse donc le milieu et relève les extrémités.

::demo bruits couleurs=brown,blue,violet,grey

Il en existe d'autres, comme le bruit « velours », fait d'impulsions éparses.
