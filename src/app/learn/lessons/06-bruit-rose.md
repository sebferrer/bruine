# Le bruit rose

Le bruit rose a la même énergie dans chaque octave. Pour ça, sa puissance doit baisser quand la fréquence monte : chaque fois que la fréquence double, la puissance par hertz est divisée par deux. On dit qu'elle est proportionnelle à 1/f.

Une octave contient deux fois plus de hertz que la précédente, chacun deux fois moins puissant, donc le même total. Sur un spectre en octaves, ça donne une droite qui descend de 3 décibels par octave.

::demo bruits couleurs=white,pink

À l'oreille, le rose est bien plus doux que le blanc. On le compare souvent à une mer calme ou à une pluie régulière. La vidéo de dix heures « bruit blanc pour dormir » dont parle l'article était d'ailleurs du rose : on appelle souvent « bruit blanc » toutes ses variantes.

## Plusieurs façons d'en fabriquer

Il y a plusieurs façons de fabriquer du rose :

- **Voss-McCartney**, l'algorithme de l'article : on additionne des sources de hasard qui changent de moins en moins souvent. C'est la leçon suivante.
- **Les filtres de Paul Kellet** : on fait passer du blanc dans quelques filtres très simples, réglés pour que leur somme suive la pente. La version économe en utilise trois et tient à 0,5 dB près, la version précise en utilise sept, à 0,05 dB près.
- **La mise en forme par FFT** : on tire un spectre au hasard, on lui donne la pente voulue, puis on revient dans le temps par FFT inverse. Les morceaux se recouvrent en fondu, si bien qu'il n'y a jamais de raccord.

Toutes donnent du rose. Leurs petites différences s'entendent parfois, et se voient sur le spectre.
