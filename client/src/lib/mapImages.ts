const MAP_IMAGES: Record<string, string> = {
  'de_dust2': '/maps/de_dust2.jpg',
  'dust2': '/maps/de_dust2.jpg',
  'Dust2': '/maps/de_dust2.jpg',
  'de_mirage': '/maps/de_mirage.jpg',
  'mirage': '/maps/de_mirage.jpg',
  'Mirage': '/maps/de_mirage.jpg',
  'de_inferno': '/maps/de_inferno.jpeg',
  'inferno': '/maps/de_inferno.jpeg',
  'Inferno': '/maps/de_inferno.jpeg',
  'de_nuke': '/maps/de_nuke.jpg',
  'nuke': '/maps/de_nuke.jpg',
  'Nuke': '/maps/de_nuke.jpg',
  'de_ancient': '/maps/de_ancient.jpg',
  'ancient': '/maps/de_ancient.jpg',
  'Ancient': '/maps/de_ancient.jpg',
  'de_anubis': '/maps/de_anubis.jpg',
  'anubis': '/maps/de_anubis.jpg',
  'Anubis': '/maps/de_anubis.jpg',
  'de_vertigo': '/maps/de_vertigo.jpeg',
  'vertigo': '/maps/de_vertigo.jpeg',
  'Vertigo': '/maps/de_vertigo.jpeg',
  'de_train': '/maps/de_train.png',
  'train': '/maps/de_train.png',
  'Train': '/maps/de_train.png',
};

export function getMapImage(mapName: string): string | null {
  const normalizedName = mapName.toLowerCase().replace(/\s+/g, '_');
  
  if (MAP_IMAGES[mapName]) {
    return MAP_IMAGES[mapName];
  }
  
  if (MAP_IMAGES[normalizedName]) {
    return MAP_IMAGES[normalizedName];
  }
  
  if (MAP_IMAGES[`de_${normalizedName}`]) {
    return MAP_IMAGES[`de_${normalizedName}`];
  }
  
  return null;
}

export function getMapImageWithFallback(mapName: string): string {
  return getMapImage(mapName) || '/maps/default.png';
}

export const ACTIVE_DUTY_MAPS = [
  'Dust2',
  'Mirage', 
  'Inferno',
  'Nuke',
  'Ancient',
  'Anubis',
  'Vertigo'
];
