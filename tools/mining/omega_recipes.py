"""Generate recipe/volume evidence for Omega from explicitly archived CCP SDE tables.
No network, no synthetic recipes. Keep Dogma/EOS 3724492 evidence independent.
"""
import argparse
import hashlib
import json
from pathlib import Path


def rows(path):
    with path.open(encoding='utf-8') as stream:
        for line in stream:
            yield json.loads(line)


def sha(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', type=Path, required=True)
    parser.add_argument('--source', type=Path, default=Path('src/mining_data.js'))
    parser.add_argument('--legacy-recipes', type=Path, default=Path('src/refine.js'))
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--report', type=Path, required=True)
    args=parser.parse_args()
    meta=json.loads((args.archive/'release-current.json').read_text(encoding='utf-8'))
    material=json.loads(args.source.read_text(encoding='utf-8').split('const MINE=',1)[1].strip().removesuffix(';'))['mats']
    old,_=json.JSONDecoder().raw_decode(args.legacy_recipes.read_text(encoding='utf-8').split('const REFINE=',1)[1])
    ids={m[k] for m in material for k in ('id','cid') if m.get(k)}
    recipe_ids={m[k] for m in material if m['cat'] in ('moon','ice') for k in ('id','cid') if m.get(k)}
    recipes={r['typeID']: {p['materialTypeID']:p['quantity'] for p in r['materials']}
             for r in rows(args.archive/'typeMaterials.jsonl') if r['typeID'] in recipe_ids}
    product_ids={k for r in recipes.values() for k in r}
    wanted=ids|product_ids
    types={r['typeID']:r for r in rows(args.archive/'types.jsonl') if r['typeID'] in wanted}
    compression={r['typeID']:r['compressedTypeID'] for r in rows(args.archive/'compressibleTypes.jsonl')}
    output={'build':meta['buildNumber'],'release':meta['release'],'materials':{},'cargoVolumes':{},'productIds':{}}
    results=[]
    for m in material:
        raw,comp=m['id'],m.get('cid'); a,b=types.get(raw),types.get(comp)
        error=[]
        if not a or not b or compression.get(raw)!=comp: error.append('compression-mapping')
        elif a['name']['en']!=m['n'] or b['name']['en']!='Compressed '+m['n']:error.append('type-name')
        elif a.get('volume')!=m['vol'] or not isinstance(b.get('volume'),(int,float)) or b['volume']<=0:error.append('volume')
        if not error:
            output['cargoVolumes'][raw]=a['volume'];output['cargoVolumes'][comp]=b['volume']
        if m['cat'] in ('moon','ice'):
            ra,rb=recipes.get(raw),recipes.get(comp)
            if not ra or not rb or ra!=rb or a.get('portionSize')!=b.get('portionSize'):error.append('recipe-or-batch-mismatch')
            if any(not types.get(k) or not types[k].get('volume') for k in (ra or {})):error.append('product-data-missing')
            if not error:
                batch=a['portionSize']; values={types[k]['name']['en']:q for k,q in ra.items()}
                base=m['n'] if m['n'] in old else next((name for name in old if old[name]['cat']==m['cat'] and (m['n'].endswith(' '+name) or m['n']==name+' IV-Grade')), m['n'])
                record={'base':base,'cat':m['cat'],'batch':batch,'out':values,'rawId':raw,'compressedId':comp}
                output['materials'][raw]=record
                for k in ra:
                    output['productIds'][types[k]['name']['en']]=k
                    output['cargoVolumes'][k]=types[k]['volume']
                legacy=old.get(m['n']); legacy_equal=None if legacy is None else legacy['batch']==batch and legacy['out']==values
                results.append({'material':m['n'],'status':'PASS','rawId':raw,'compressedId':comp,'batch':batch,'productCount':len(ra),'legacyRecipeEqual':legacy_equal})
                continue
        results.append({'material':m['n'],'status':'FAIL' if error else 'PASS','rawId':raw,'compressedId':comp,'reason':error})
    report={'build':meta['buildNumber'],'release':meta['release'],'sha256':{name:sha(args.archive/name) for name in ('release-current.json','typeMaterials.jsonl','compressibleTypes.jsonl','types.jsonl')},'results':results}
    args.report.write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf-8')
    args.output.write_text('// Generated from CCP SDE '+meta['release']+' by tools/mining/omega_recipes.py.\nconst OmegaMaterialCatalog = Object.freeze('+json.dumps(output,indent=2,ensure_ascii=False)+');\nif (typeof module !== "undefined" && module.exports) module.exports = OmegaMaterialCatalog;\n',encoding='utf-8')
    print(json.dumps({'PASS':sum(r['status']=='PASS' for r in results),'FAIL':sum(r['status']=='FAIL' for r in results),'recipes':len(output['materials']),'legacyDiscrepancies':[r['material'] for r in results if r.get('legacyRecipeEqual') is False]}))
    return int(any(r['status']=='FAIL' for r in results))


if __name__=='__main__':
    raise SystemExit(main())
