"""Le niveau d'occupation, de 1 à 5, qui choisira la couleur d'un nœud ou d'une arête."""


def niveau(taux):
    """Range un taux d'occupation τ dans un des 5 niveaux de la palette, avec les bornes
    0,2 / 0,4 / 0,6 / 0,8 : une borne appartient au niveau du dessus (0,2 donne le
    niveau 2). Un taux de 1 ou plus (lieu plein) donne le niveau 5.
    Les seuils de la consigne, 0,4 et 0,8, tombent sur des bornes."""
    if taux < 0.2:
        return 1
    if taux < 0.4:
        return 2
    if taux < 0.6:
        return 3
    if taux < 0.8:
        return 4
    return 5
