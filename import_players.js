// Script to bulk import players from CSV data
const csvData = [
  {Team: "3DMAX", steam_id: "76561198031890115", Player: "Lucky", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "3DMAX", steam_id: "76561198013295375", Player: "bodyy", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "3DMAX", steam_id: "76561198168198200", Player: "Ex3rcice", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "3DMAX", steam_id: "76561198179538505", Player: "Graviti", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "3DMAX", steam_id: "76561198045739761", Player: "Maka", "In-Game Leader?": "Yes", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "Astralis", steam_id: "76561197987713664", Player: "dev1ce", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "Astralis", steam_id: "76561198005107817", Player: "Staehr", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "Astralis", steam_id: "76561198022365638", Player: "stavn", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "Astralis", steam_id: "76561198120557348", Player: "jabbi", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "Aurora", steam_id: "76561197967432889", Player: "MAJ3R", "In-Game Leader?": "Yes", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "Aurora", steam_id: "76561198044118796", Player: "XANTARES", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "Aurora", steam_id: "76561198083485506", Player: "woxic", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "Aurora", steam_id: "76561198410750263", Player: "jottAAA", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "Aurora", steam_id: "76561198812513923", Player: "Wicadia", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "Betclic", steam_id: "76561198178737429", Player: "jcobbb", "In-Game Leader?": "", "T Role": "Unassigned", "CT Role": "Unassigned"},
  {Team: "Betclic", steam_id: "76561198107012488", Player: "Demho", "In-Game Leader?": "", "T Role": "Unassigned", "CT Role": "Unassigned"},
  {Team: "Betclic", steam_id: "76561198077677671", Player: "Prism", "In-Game Leader?": "", "T Role": "Unassigned", "CT Role": "Unassigned"},
  {Team: "Betclic", steam_id: "76561198308155775", Player: "hfah", "In-Game Leader?": "", "T Role": "Unassigned", "CT Role": "Unassigned"},
  {Team: "Betclic", steam_id: "76561198254686734", Player: "hypex", "In-Game Leader?": "", "T Role": "Unassigned", "CT Role": "Unassigned"},
  {Team: "BIG", steam_id: "76561197961491680", Player: "tabseN", "In-Game Leader?": "Yes", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "BIG", steam_id: "76561198078771373", Player: "JDC", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "BIG", steam_id: "76561198170631091", Player: "Krimbo", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "BIG", steam_id: "76561198139604328", Player: "hyped", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "BIG", steam_id: "76561198144926364", Player: "kyuubii", "In-Game Leader?": "", "T Role": "Support", "CT Role": "Rotator"},
  {Team: "Complexity", steam_id: "76561198060367310", Player: "hallzerk", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "Complexity", steam_id: "76561198171719689", Player: "cxzi", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "Complexity", steam_id: "76561198191236195", Player: "Grim", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "Complexity", steam_id: "76561198410085211", Player: "nicx", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Anchor"},
  {Team: "Complexity", steam_id: "76561198021715100", Player: "JT", "In-Game Leader?": "Yes", "T Role": "Support", "CT Role": "Rotator"},
  {Team: "FaZe Clan", steam_id: "76561197989430253", Player: "karrigan", "In-Game Leader?": "Yes", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "FaZe Clan", steam_id: "76561197997351207", Player: "rain", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "FaZe Clan", steam_id: "76561198066693739", Player: "EliGE", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "FaZe Clan", steam_id: "76561198201620490", Player: "broky", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "FaZe Clan", steam_id: "76561198068422762", Player: "frozen", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "FURIA", steam_id: "76561197960690195", Player: "FalleN", "In-Game Leader?": "Yes", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "FURIA", steam_id: "76561198164970560", Player: "yuurih", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "FURIA", steam_id: "76561198058500492", Player: "KSCERATO", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "G2 Esports", steam_id: "76561197982141573", Player: "Snax", "In-Game Leader?": "Yes", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "G2 Esports", steam_id: "76561198012872053", Player: "huNter-", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "G2 Esports", steam_id: "76561198068002993", Player: "HeavyGoD", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "G2 Esports", steam_id: "76561198080703143", Player: "malbsMd", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "GamerLegion", steam_id: "76561198034172415", Player: "REZ", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "GamerLegion", steam_id: "76561198310561479", Player: "PR", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "GamerLegion", steam_id: "76561198316706174", Player: "Tauson", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "GamerLegion", steam_id: "76561198098071693", Player: "sl3nd", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "GamerLegion", steam_id: "76561199009468655", Player: "ztr", "In-Game Leader?": "", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "Legacy", steam_id: "76561198194325317", Player: "dumau", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "Legacy", steam_id: "76561198850020186", Player: "latto", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "Legacy", steam_id: "76561198061763596", Player: "n1ssim", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "Legacy", steam_id: "76561198074017668", Player: "lux", "In-Game Leader?": "Yes", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "Legacy", steam_id: "76561198100494962", Player: "saadzin", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "MOUZ", steam_id: "76561198193174134", Player: "xertioN", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "MOUZ", steam_id: "76561198355739212", Player: "torzsi", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "MOUZ", steam_id: "76561198138828475", Player: "Brollan", "In-Game Leader?": "Yes", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "MOUZ", steam_id: "76561198855375325", Player: "jimpphat", "In-Game Leader?": "", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "MOUZ NXT", steam_id: "76561198998266210", Player: "xelex", "In-Game Leader?": "", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "Natus Vincere", steam_id: "76561198013243326", Player: "Aleksib", "In-Game Leader?": "Yes", "T Role": "Support", "CT Role": "Rotator"},
  {Team: "Natus Vincere", steam_id: "76561198050250233", Player: "iM", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "Natus Vincere", steam_id: "76561198176878303", Player: "jL", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "Natus Vincere", steam_id: "76561198246607476", Player: "b1t", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Anchor"},
  {Team: "Natus Vincere", steam_id: "76561199063068840", Player: "w0nderful", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "No Team", steam_id: "76561198067763828", Player: "chelo", "In-Game Leader?": "", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "No Team", steam_id: "76561198118646644", Player: "Skullz", "In-Game Leader?": "", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "No Team", steam_id: "76561198004115516", Player: "cadiaN", "In-Game Leader?": "Yes", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "No Team", steam_id: "76561198047876970", Player: "Djoko", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "paiN", steam_id: "76561198350342505", Player: "nqz", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "paiN", steam_id: "76561198120491311", Player: "dav1deu$", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "paiN", steam_id: "76561198015308884", Player: "biguzera", "In-Game Leader?": "Yes", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "paiN", steam_id: "76561198377335846", Player: "snow", "In-Game Leader?": "", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "Team Falcons", steam_id: "76561197983956651", Player: "Magisk", "In-Game Leader?": "", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "Team Falcons", steam_id: "76561197996678278", Player: "TeSeS", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "Team Falcons", steam_id: "76561198041683378", Player: "NiKo", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "Team Falcons", steam_id: "76561198799340122", Player: "degster", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "Team Falcons", steam_id: "76561198057282432", Player: "kyxsan", "In-Game Leader?": "", "T Role": "Support", "CT Role": "Rotator"},
  {Team: "Team Falcons", steam_id: "76561198074762801", Player: "m0NESY", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "Team Liquid", steam_id: "76561197977105184", Player: "jks", "In-Game Leader?": "", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "Team Liquid", steam_id: "76561198001151695", Player: "NAF", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Anchor"},
  {Team: "Team Liquid", steam_id: "76561198016255205", Player: "Twistzz", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "Team Liquid", steam_id: "76561198053126645", Player: "NertZ", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "Team Liquid", steam_id: "76561198283989223", Player: "ultimate", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "Team Liquid", steam_id: "76561198150673360", Player: "Siuhy", "In-Game Leader?": "Yes", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "Team Spirit", steam_id: "76561198081484775", Player: "sh1ro (SH1R0)", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "Team Spirit", steam_id: "76561198386265483", Player: "donk", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "Team Spirit", steam_id: "76561198995880877", Player: "zont1x", "In-Game Leader?": "", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "Team Spirit", steam_id: "76561199063238565", Player: "magixx", "In-Game Leader?": "", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "Team Spirit", steam_id: "76561198045898864", Player: "Chopper", "In-Game Leader?": "Yes", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "Team Vitality", steam_id: "76561197973140692", Player: "mezii", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "Team Vitality", steam_id: "76561197978835160", Player: "flameZ", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "Team Vitality", steam_id: "76561197989744167", Player: "apEX", "In-Game Leader?": "Yes", "T Role": "Support", "CT Role": "Rotator"},
  {Team: "Team Vitality", steam_id: "76561197991272318", Player: "ropz", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Anchor"},
  {Team: "Team Vitality", steam_id: "76561198113666193", Player: "ZywOo", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "The MongolZ", steam_id: "76561198838822582", Player: "Mzinho", "In-Game Leader?": "", "T Role": "Support", "CT Role": "Anchor"},
  {Team: "The MongolZ", steam_id: "76561198920720017", Player: "Senzu", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "The MongolZ", steam_id: "76561198959824088", Player: "bLitz", "In-Game Leader?": "Yes", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "The MongolZ", steam_id: "76561198966340160", Player: "Techno4K", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "The MongolZ", steam_id: "76561199203563345", Player: "910-", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
  {Team: "Virtus.pro", steam_id: "76561197995817501", Player: "FL1T", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Rotator"},
  {Team: "Virtus.pro", steam_id: "76561198000827804", Player: "mir", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "Virtus.pro", steam_id: "76561198014259134", Player: "FL4MUS", "In-Game Leader?": "", "T Role": "Spacetaker", "CT Role": "Anchor"},
  {Team: "Virtus.pro", steam_id: "76561198044045107", Player: "electronic", "In-Game Leader?": "Yes", "T Role": "Spacetaker", "CT Role": "Rotator"},
  {Team: "Virtus.pro", steam_id: "76561198080114546", Player: "fame", "In-Game Leader?": "", "T Role": "Lurker", "CT Role": "Anchor"},
  {Team: "Virtus.pro", steam_id: "76561198055109028", Player: "ICY", "In-Game Leader?": "", "T Role": "AWP", "CT Role": "AWP"},
];

async function importPlayers() {
  try {
    console.log(`🔄 Importing ${csvData.length} players...`);
    
    const response = await fetch('http://localhost:3000/api/teams-players/bulk-import', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ players: csvData })
    });

    const result = await response.json();
    
    if (response.ok) {
      console.log('✅ Import successful:', result.message);
      console.log(`📊 Stats: ${result.inserted} processed`);
    } else {
      console.error('❌ Import failed:', result.error);
    }
  } catch (error) {
    console.error('❌ Network error:', error.message);
  }
}

// Run the import
importPlayers();