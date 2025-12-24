const MAP_IMAGES: Record<string, string> = {
  'de_dust2': '/maps/de_dust2.png',
  'dust2': '/maps/de_dust2.png',
  'Dust2': '/maps/de_dust2.png',
  'de_mirage': '/maps/de_mirage.png',
  'mirage': '/maps/de_mirage.png',
  'Mirage': '/maps/de_mirage.png',
  'de_inferno': '/maps/de_inferno.png',
  'inferno': '/maps/de_inferno.png',
  'Inferno': '/maps/de_inferno.png',
  'de_nuke': '/maps/de_nuke.png',
  'nuke': '/maps/de_nuke.png',
  'Nuke': '/maps/de_nuke.png',
  'de_ancient': '/maps/de_ancient.png',
  'ancient': '/maps/de_ancient.png',
  'Ancient': '/maps/de_ancient.png',
  'de_anubis': '/maps/de_anubis.png',
  'anubis': '/maps/de_anubis.png',
  'Anubis': '/maps/de_anubis.png',
  'de_vertigo': '/maps/de_vertigo.png',
  'vertigo': '/maps/de_vertigo.png',
  'Vertigo': '/maps/de_vertigo.png',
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
