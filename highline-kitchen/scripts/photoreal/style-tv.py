# The living room in front of a TV unit: sofa, rug, low table, objects on the shelves. Run by style.py.
sf=J['sofa']; SC={'walnut':('#8b907f','cream','rust','cream','velvetgreen'),'marble':('#d9d0c1','velvetgreen','cream','mustard','cream'),'slats':('#cbb99f','rust','cream','velvetgreen','cream'),'white':('#8d949b','cream','mustard','cream','rust')}[DS['tvstyle']]
rugmesh(sf['x'],sf['z']-.85,3.4,2.5,rugmat('hl.rugtv',sf['x'],sf['z']-.85,3.4,2.5,'gen/rug1.jpg'),.016)
sofa(sf['x'],sf['z'],sf['len'],fabric('hl.sofatv',hexc(SC[0]),'assets/poly_wool_herringbone',.27,depth=.9,vary=.13),SC[1:])
put('modern_coffee_table_01',sf['x'],.017,sf['z']-1.35,0,.95)
