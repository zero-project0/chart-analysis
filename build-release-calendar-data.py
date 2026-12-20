"""Build a portable release-calendar snapshot from the verified collection JSON."""
import argparse,datetime,json,pathlib

EXCLUDED_RELEASE_IDS = {'spotify:album:2jHocXDXI9yBAVqu07Ghat'}

def apply_release_credits(snapshot):
    overrides = json.loads(pathlib.Path(__file__).with_name('release-credit-overrides.json').read_text(encoding='utf-8'))
    artists = {row['name']: row for row in snapshot['artists']}
    for release in snapshot['releases']:
        credit = next((overrides[version['id']] for version in release['versions'] if version['id'] in overrides), None)
        if credit is None:
            continue
        name = credit['artist']
        release['groups'] = [name]
        release['creditSourceUrl'] = credit['sourceUrl']
        if name not in artists:
            artists[name] = {'name': name, 'idConfirmed': bool(credit.get('spotifyArtistUri')), 'chartScope': credit['chartScope']}
            snapshot['artists'].append(artists[name])
    snapshot['meta']['registeredGroups'] = len(artists)
    snapshot['meta']['identifiedGroups'] = sum(row['idConfirmed'] for row in artists.values())
    snapshot['meta']['groupsWithReleases'] = len({group for release in snapshot['releases'] for group in release['groups']})
    return snapshot

def build(source):
    data=json.loads(source.read_text(encoding='utf-8'))
    override_file=pathlib.Path(__file__).with_name('release-date-overrides.json')
    overrides={r['id']:r for r in json.loads(override_file.read_text(encoding='utf-8'))['entries']} if override_file.exists() else {}
    rows=[]
    for r in data['releases']:
        if any(v['uri'] in EXCLUDED_RELEASE_IDS for v in r['versions']):
            continue
        date=datetime.date.fromisoformat(r['release_date'])
        if date.year not in (2025,2026):raise ValueError('Unexpected release year')
        if not r['groups']:raise ValueError('Release without a classified artist')
        versions=[]
        for v in r['versions']:
            versions.append({'id':v['uri'],'url':v['url'],'trackCount':v['track_count'],'complete':v['tracklist_complete'],'tracks':[{'title':t['title'],'unannounced':t.get('is_placeholder',False)} for t in v['tracks']]})
        rows.append({'id':versions[0]['id'],'date':r['release_date'],'title':r['title'],'type':r['type'],'groups':r['groups'],'trackCount':r['track_count'],'url':r['url'],'cover':r['cover_url'],'prereleaseAtCheck':r['is_prerelease'],'versions':versions})
        override=next((overrides[v['id']] for v in versions if v['id'] in overrides),None)
        if override:
            datetime.date.fromisoformat(override['date'])
            rows[-1].update(date=override['date'],spotifyDate=r['release_date'],dateSource=override['source'],dateSourceUrl=override['sourceUrl'])
    if len({r['id'] for r in rows})!=len(rows):raise ValueError('Duplicate release ID')
    m=data['metadata'];coverage=source.parent/'coverage.json'
    artists=[{'name':r['artist'],'idConfirmed':bool(r['spotify_uri'])} for r in json.loads(coverage.read_text(encoding='utf-8'))] if coverage.exists() else [{'name':n,'idConfirmed':True} for n in sorted({n for r in rows for n in r['groups']})]
    return apply_release_credits({'meta':{'checkedAt':m['collected_at'],'firstMonth':'2025-01','lastMonth':'2026-12','scope':'国内ボーイズグループ','releaseCount':len(rows),'source':'Spotify','dateMeaning':'Spotify上の作品リリース日を基本とし、公式の国内配信日が確認できる場合はそちらを優先します。初回配信日と異なる再発・特別版・ライブ盤なども含みます。','coverageNote':'検索・公開ページの表示上限があり、全作品の網羅は未確認です。未収集をリリースなしとは判定していません。'},'artists':artists,'releases':rows})

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--input',type=pathlib.Path,required=True);p.add_argument('--output',type=pathlib.Path,default=pathlib.Path(__file__).parent/'release-calendar-data.json');a=p.parse_args()
    result=build(a.input);a.output.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8');print(json.dumps({'releases':len(result['releases']),'bytes':a.output.stat().st_size}))
