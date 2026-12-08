// Starters proposés au choix dans chaque groupe de versions : PokeAPI n'a pas cette donnée, la liste est tenue
// à la main (slugs PokeAPI) et chargée dans "VersionGroupStarter" à chaque import. À compléter à la sortie d'un jeu.
// Chaque groupe est un choix : en prendre un écarte les autres du même groupe pour la partie.
// Un starter imposé (Jaune : Pikachu ; Let's Go : Pikachu ou Évoli) n'écarte rien : pas de ligne.

const KANTO = ["bulbasaur", "charmander", "squirtle"];
const JOHTO = ["chikorita", "cyndaquil", "totodile"];
const HOENN = ["treecko", "torchic", "mudkip"];
const SINNOH = ["turtwig", "chimchar", "piplup"];
const UNOVA = ["snivy", "tepig", "oshawott"];
const KALOS = ["chespin", "fennekin", "froakie"];
const ALOLA = ["rowlet", "litten", "popplio"];
const GALAR = ["grookey", "scorbunny", "sobble"];
const PALDEA = ["sprigatito", "fuecoco", "quaxly"];

export const STARTER_CHOICES: Record<string, string[][]> = {
  "red-blue": [KANTO],
  "red-green-japan": [KANTO],
  "blue-japan": [KANTO],
  "firered-leafgreen": [KANTO],
  "gold-silver": [JOHTO],
  crystal: [JOHTO],
  "heartgold-soulsilver": [JOHTO],
  "ruby-sapphire": [HOENN],
  emerald: [HOENN],
  "omega-ruby-alpha-sapphire": [HOENN],
  "diamond-pearl": [SINNOH],
  platinum: [SINNOH],
  "brilliant-diamond-shining-pearl": [SINNOH],
  "black-white": [UNOVA],
  "black-2-white-2": [UNOVA],
  // X et Y : le trio de Kalos au départ, puis un starter de Kanto plus tard dans l'aventure.
  "x-y": [KALOS, KANTO],
  "sun-moon": [ALOLA],
  "ultra-sun-ultra-moon": [ALOLA],
  "sword-shield": [GALAR],
  "legends-arceus": [["rowlet", "cyndaquil", "oshawott"]],
  "scarlet-violet": [PALDEA],
  "legends-za": [["chikorita", "tepig", "totodile"]],
};
