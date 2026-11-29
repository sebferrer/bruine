# Le passe-bas à un pôle

Pour adoucir un son, on retire une partie de ses aigus avec un **filtre passe-bas**. Sa fréquence de coupure est l'endroit où le son a perdu 3 dB, soit environ 30 % de son amplitude. En dessous, le son passe presque intact. Au-dessus, il s'atténue de plus en plus.

On pourrait le faire par FFT : décomposer, effacer des fréquences, reconstruire. C'est ce que font les prothèses auditives ou les logiciels de débruitage. Mais il existe bien plus simple, une seule ligne de calcul :

```
sortie = a × sortie précédente + (1 - a) × entrée
```

C'est une moyenne pondérée entre ce qu'on vient de sortir et ce qui arrive. Avec `a` proche de 0, la sortie recopie l'entrée et le filtre ne fait rien. Avec `a` proche de 1, la sortie bouge à peine et les variations rapides, les aigus, sont gommées. Comme la sortie dépend de la sortie précédente, on parle de filtre récursif, ou IIR du premier ordre.

::demo passe-bas

L'article prend `a = 0,8`, soit une coupure vers 1 600 Hz à 44 100 Hz. Mais la coupure dépend aussi de la fréquence d'échantillonnage : à 48 000 Hz, le même `a` coupe un peu plus haut. Ici, on fait donc l'inverse : on part de la coupure voulue et on en déduit `a`.

```
a = e^(-2π × coupure / fréquence d'échantillonnage)
```

Voss-McCartney suivi de ce filtre, c'est le premier bruit vraiment agréable de l'article, entre la brise légère et la mer calme.
