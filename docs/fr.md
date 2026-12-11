# Escea

Connectez vos foyers au gaz **Escea** à Gladys, sur votre réseau local, avec le protocole
qu'utilise l'appli Escea : sans le cloud.

> **Développée sans le matériel : vos retours sont les bienvenus.** L'intégration suit la
> spécification du protocole réseau d'Escea et la bibliothèque `pescea` utilisée par Home
> Assistant, et elle est testée contre un foyer simulé. Dites-nous sur le forum Gladys comment
> elle se comporte avec le vôtre.

## Ce que vous obtenez

Un appareil par foyer :

- **feu** marche/arrêt ;
- **température de consigne**, de 4 à 30 °C en degrés entiers ;
- **température ambiante**, mesurée par le foyer (degrés entiers) ;
- **ventilation boost** et **effet flamme seul**, deux interrupteurs qui s'excluent (les deux
  coupés : ventilation automatique) ;
- **en ligne** ou non.

## Prérequis

- Gladys 5.2.0 ou plus récent.
- Un foyer au gaz Escea avec son module réseau (celui avec lequel dialogue l'appli Escea), sur le
  même réseau local que Gladys, avec une **adresse IP fixe** (réservation DHCP dans votre box).
- Rien d'autre : le foyer ne demande aucun mot de passe sur le réseau local.

## Configuration

| Réglage                            | Quoi saisir                                                                             |
| ---------------------------------- | --------------------------------------------------------------------------------------- |
| Adresses des foyers                | Adresses IP, séparées par des virgules, ex. `192.0.2.10`. Vide : utilisez la recherche. |
| Intervalle de rafraîchissement     | 10 s à 1 min (30 s par défaut). Un petit échange UDP par foyer à chaque fois.           |
| Autoriser les commandes            | Désactivé par défaut : voir plus bas.                                                   |
| Langue des noms de fonctionnalités | Noms donnés aux fonctionnalités d'un nouveau foyer.                                     |

Enregistrez, puis utilisez **Tester la connexion** : elle affiche le numéro de série de chaque
foyer, s'il est allumé et la température ambiante, ou pourquoi il ne répond pas. Les foyers
apparaissent alors dans l'onglet **Découverte** : ajoutez-les.

## Recherche

L'onglet **Découverte** sait aussi chercher : Gladys diffuse sur votre réseau la requête « recherche
de foyers » du protocole (port UDP 3300, que l'écran d'installation vous demande d'autoriser) et
propose les foyers qui répondent. Selon le firmware, le foyer peut envoyer sa réponse là où Gladys
n'écoute pas : si la recherche ne trouve rien, saisissez l'adresse dans la configuration. Une fois
ajouté, un foyer est lu à sa dernière adresse connue même s'il n'est pas dans la configuration, et
retrouvé à une nouvelle adresse dès que vous la saisissez.

## Commandes

Tant que **Autoriser les commandes** est désactivé, Gladys ne fait que lire les foyers : tout
changement est refusé, en rouge. Une fois activé, le feu, la consigne, la ventilation boost et
l'effet flamme se règlent depuis l'appareil, le widget et les scènes. Les commandes génériques
d'interrupteur du cœur (« allumer/éteindre les interrupteurs » dans une scène ou dans le chat)
atteignent alors aussi le feu. Le widget demande une confirmation avant d'allumer ou d'éteindre.

Un feu au gaz que personne ne surveille est un risque : n'autorisez les commandes que si vous
acceptez qu'une scène, ou un appui malheureux, allume le foyer.

Comment le foyer se comporte :

- Après un allumage ou une extinction, il lui faut environ une minute avant la commande suivante :
  Gladys indique combien de secondes attendre. L'extinction est toujours envoyée, même pendant
  cette minute ou quand le foyer semble injoignable.
- La ventilation boost et l'effet flamme sont refusés tant que le feu est éteint (Gladys relit le
  foyer juste avant) : le foyer s'allumerait tout seul. En activer un coupe l'autre ; en couper un
  laisse l'autre tel quel.
- Une commande que le foyer n'accuse pas peut tout de même s'appliquer : vérifiez son état avant
  de réessayer.

## Scènes

Déclencheur **Escea : consigne atteinte** : le foyer est allumé et la pièce vient d'atteindre sa
température de consigne (elle était en dessous à la lecture précédente). Filtre par foyer.
Variables : nom du foyer, température ambiante, température de consigne. Il ne se déclenche
jamais au démarrage de l'intégration, ni au retour d'un foyer injoignable.

Action **Commande du foyer Escea** (demande « Autoriser les commandes ») : allumer, en réglant
d'abord la consigne si besoin, ou éteindre (la consigne est alors ignorée). Elle échoue en rouge
si le foyer refuse ou ne répond pas.

## Tableau de bord

Le widget **Escea** affiche les températures ambiante et de consigne, puis le feu et le mode de
ventilation. Avec les commandes autorisées, il ajoute **Allumer**, **Éteindre**, un bouton qui
ouvre un formulaire pour la consigne et, quand le feu est allumé, **Boost** et **Flamme seule**
(un nouvel appui revient à la ventilation automatique). Le réglage **Masquer** retire le bloc
d'état, les boutons marche/arrêt, le bouton de consigne ou les boutons de ventilation.

## Limites

- Développée sans le matériel : le protocole vient de la spécification d'Escea et de pescea ; le
  comportement exact de chaque modèle et firmware n'est pas connu. Dites-le-nous.
- Les programmations du foyer restent dans l'appli Escea.
- Les températures sont en degrés entiers : c'est ce qu'envoie le foyer.
- Le protocole n'a pas de mot de passe : n'importe qui sur votre réseau local peut commander le
  foyer, comme avec l'appli Escea.
- La recherche peut ne rien trouver (voir plus haut) : il faut alors saisir l'adresse.

## Dépannage

- **Ne répond pas** : vérifiez l'adresse, que le foyer est sous tension et répond dans l'appli
  Escea, et que Gladys et le foyer sont sur le même réseau. Un pare-feu doit laisser passer le
  port UDP 3300.
- **Pas un foyer Escea** : un autre appareil a répondu à cette adresse.
- **Injoignable** (en ligne à 0) : le foyer n'a pas répondu deux fois de suite ; ses dernières
  valeurs restent. Il est de nouveau identifié par son numéro de série dès qu'il répond.
- Journaux : réglez `LOG_LEVEL=debug` pour voir chaque échange.

## Crédits

Construite à partir de la spécification des communications réseau des foyers Escea et de ce que
[pescea](https://github.com/lazdavila/pescea) (Laz Davila, GPL-3.0) a appris des foyers, tel que
l'utilise l'intégration Home Assistant `escea` (Apache 2.0). Aucun code n'a été copié. Sans lien
avec Escea.
