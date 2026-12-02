"""Survey-space ground removal for the fixed, independently drawn depot boundary."""
from PIL import Image, ImageDraw, ImageFilter

SURVEY_SIZE = (1536,1024)
# Survey top of the stores' retaining coping, where the open safety railing sits.
STORE_LEDGE=[(1059,190.5),(1080,191.6),(1106,192.0),(1132,192.2),(1162,192.5),
             (1192,192.3),(1220,191.5),(1250,190.2),(1275,187.8),(1294,185.4),
             (1320,178.5),(1340,172.1),(1356,165.3)]



# True upper contours at the two load-bearing gate piers. Older strip mattes
# included triangular wedges of the old road painted behind the cap/rail.
PIER_BACKDROPS=[
    [(537,767),(600,767),(600,811),(596.7,811),(596.5,796.5),(594.3,794.5),
     (589.0,793.6),(583.5,793.3),(573.4,793.5),(568.1,793.7),(565.7,795.2),
     (563.8,798.3),(562.6,802),(562.6,810.8),(559.4,810.6),(557.7,807.6),
     (556.1,808.1),(554,812.3),(546.8,812.4),(546.1,810.2),(544.8,809.7),
     (543.6,810.1),(542.9,812.5),(537,813)],
    [(702,767),(766,767),(766,813.5),(759.1,812.2),(757.2,811.5),(754.9,811.6),
     (752.3,809.1),(750.1,809.2),(749.2,811),(747.1,811.1),(746.7,796.2),
     (744.2,794.8),(739,794.2),(729.5,793.6),(722.3,794),(719.2,794.3),
     (718.2,795.5),(717.6,807.0),(702,807)],
]


def boundary_ground_mask():
    mask = Image.new('L',SURVEY_SIZE)
    draw = ImageDraw.Draw(mask)
    # All debris, crates, gate leaves, seven runs of chain link, the muddy
    # pixels visible through their openings, and the little posts at the
    # rear of the stores used to be a single flattened patch. Stop at the
    # foot of the terrace rail so that the lower retaining wall stays put.
    draw.polygon([
        (998,111),(1010,94),(1077,79),(1096,78),(1213,80),(1275,86),
        (1324,103),(1331,109),(1330,157),(1305,172),(1265,180),
        (1200,181),(1150,181),(1071,176),(1038,172),(1000,158)
    ],fill=255)
    # The old painted elbow and its lowest flange protrude below the wall
    # occluder. The v13 relief has one continuous pipe and a full outlet.
    draw.polygon([(312,814),(326,815),(349,822),(356,832),(356,846),
                  (377,851),(385,861),(386,878),(385,887),(362,886),
                  (357,875),(345,871),(338,859),(337,841),(310,832)],fill=255)
    # The two chalk-white star shapes and ghost outlet extend *below* the
    # physical flange at y883. Clean their entire low-resolution floor bloom.
    draw.polygon([(306,871),(324,869),(343,867),(363,872),(388,880),(395,890),
                  (393,902),(384,910),(357,910),(342,905),(316,900),(305,892)],fill=255)
    draw.polygon([(x,y-19) for x,y in STORE_LEDGE]+[(x,y+1.3) for x,y in reversed(STORE_LEDGE)],fill=255)
    # Twin-rail safety barrier behind the upper jib, including the missing
    # middle span formerly painted into the movable machine.
    draw.polygon([(558,125),(704,124),(704,139.5),(559,142.6)],fill=255)
    for outline in PIER_BACKDROPS: draw.polygon(outline,fill=255)
    for x in (578.8,730.6):
        draw.polygon([(x-5.2,794.6),(x-4.7,786.6),(x-7,785.4),(x-6.1,782.7),
                      (x-1.8,777.3),(x+.5,776.6),(x+5.4,781.3),(x+7,784.5),
                      (x+5,787),(x+5.3,794.1),(x+6.5,796.4),(x-6.4,797.8)],fill=255)
    return mask.filter(ImageFilter.GaussianBlur(1.35))
