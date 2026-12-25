# fill.py <app...>: fills the App Store page of each app through the App Store Connect API. Run on the box next to /root/stores.py. Never submits.
import sys,json,hashlib,glob,os,re,urllib.request,time,traceback
sys.path.insert(0,'/root'); from stores import *
K=os.path.dirname(os.path.abspath(__file__))
IDS=dict(clipwren='6851927357',recipes='6851927309',bendwren='6851927615',cdl='6851927617',courtfinch='6851927536',forkfinch='6851927611',talk='6851927546',pennyheron='6851927728',plusheron='6851927491',quitwren='6851928037',repheron='6851927943',streakwren='6851927820')
CAT={'Food & Drink':'FOOD_AND_DRINK','Utilities':'UTILITIES','Education':'EDUCATION','Sports':'SPORTS','Health & Fitness':'HEALTH_AND_FITNESS','Productivity':'PRODUCTIVITY','Finance':'FINANCE','Games':'GAMES'}
DO=dict(clipwren='Tap a tool, fill in the text and tap Make video. The video is made on the phone and can be saved or shared.',
 recipes='Tap Add a recipe and paste the text of a recipe or a link to a cooking website. Then change the servings or add it to the shopping list.',
 bendwren='Type a height such as 5 1/2 and choose an angle to see where to mark and bend the pipe.',
 cdl='Tap a topic and answer a question to see the explanation. The app is not made or approved by a government agency and says so.',
 courtfinch='Paste four or more names, choose knockout or league, then tap a game to enter the score.',
 forkfinch='Type "2 eggs, toast and coffee" to see calories. The food numbers come from the public USDA FoodData Central table inside the app.',
 talk='Add sections with minutes, tap start, and see how the time left is shared out.',
 pennyheron='Type "coffee 4.50" and save. Nothing connects to a bank.',
 plusheron='Tap Play today\'s puzzle, then tap numbers that touch until they make the target.',
 quitwren='Enter how many puffs or cigarettes on a normal day and tap Start. Then tap to count. The app is a counter to help people cut down and stop. It does not sell or promote tobacco or vaping, and it is not medical advice.',
 repheron='Choose equipment and days, tap Make my plan, then log a set. It is a training log, not medical advice.',
 streakwren='Tap Add a habit, then tap the square for today. Rest day keeps the streak.')
T=[0,'']
def tok():
    if time.time()-T[0]>400: T[0]=time.time(); T[1]=apple()
    return T[1]
def api(m,p,b=None,ok=False):
    for n in range(4):
        s,r=call(m,A+p,tok(),b)
        if s<500 and s!=429: break
        time.sleep(4)
    if s!=200 and not ok: raise RuntimeError(m+' '+p[:70]+' '+str(s)+' '+' | '.join((e.get('code','')+': '+e.get('detail','')+' '+str((e.get('source') or {}).get('pointer','')))[:260] for e in r.get('errors',[])[:4]))
    return s,r
rel=lambda t,i:{'data':{'type':t,'id':i}}
def rd(f): return open(f,encoding='utf-8').read().strip()
def shots(loc,kind,files):
    s,r=api('GET','/v1/appStoreVersionLocalizations/%s/appScreenshotSets'%loc); st=[x['id'] for x in r['data'] if x['attributes']['screenshotDisplayType']==kind]
    if st: st=st[0]
    else: st=api('POST','/v1/appScreenshotSets',{'data':{'type':'appScreenshotSets','attributes':{'screenshotDisplayType':kind},'relationships':{'appStoreVersionLocalization':rel('appStoreVersionLocalizations',loc)}}})[1]['data']['id']
    have=api('GET','/v1/appScreenshotSets/%s/appScreenshots'%st)[1]['data']; names={x['attributes']['fileName']:x for x in have}
    for f in files:
        n=os.path.basename(f); d=open(f,'rb').read(); m=hashlib.md5(d).hexdigest(); h=names.get(n)
        if h:
            if (h['attributes'].get('assetDeliveryState') or {}).get('state') in('COMPLETE','UPLOAD_COMPLETE'): continue
            api('DELETE','/v1/appScreenshots/'+h['id'])
        q=api('POST','/v1/appScreenshots',{'data':{'type':'appScreenshots','attributes':{'fileName':n,'fileSize':len(d)},'relationships':{'appScreenshotSet':rel('appScreenshotSets',st)}}})[1]['data']
        for o in q['attributes']['uploadOperations']:
            urllib.request.urlopen(urllib.request.Request(o['url'],method=o['method'],data=d[o['offset']:o['offset']+o['length']],headers={h['name']:h['value'] for h in o['requestHeaders']}),timeout=60).read()
        api('PATCH','/v1/appScreenshots/'+q['id'],{'data':{'type':'appScreenshots','id':q['id'],'attributes':{'uploaded':True,'sourceFileChecksum':m}}})
    return len(files)
def texts(a):
    if a!='clipwren':
        j=json.load(open(K+'/'+a+'/listing.json')); return CAT[j['category']['apple']],{'en-US':dict(name=j['name'],subtitle=j['subtitle'],description=j['description'],keywords=j['keywords'],privacy=j['privacyUrl'])}
    o={}; m=K+'/clipwren/metadata/'
    for l in sorted(os.listdir(m)):
        if os.path.isdir(m+l): o[l]=dict(name=rd(m+l+'/name.txt'),subtitle=rd(m+l+'/subtitle.txt'),description=rd(m+l+'/description.txt'),keywords=rd(m+l+'/keywords.txt'),privacy='https://norynta.com/phone-apps/privacy/')
    return 'PHOTO_AND_VIDEO',o
def one(a):
    i=IDS[a]; cat,tx=texts(a); done=[]
    info=api('GET','/v1/apps/%s/appInfos'%i)[1]['data'][0]['id']
    r={'primaryCategory':rel('appCategories',cat)}
    if cat=='GAMES': r['primarySubcategoryOne']=rel('appCategories','GAMES_PUZZLE')
    api('PATCH','/v1/appInfos/'+info,{'data':{'type':'appInfos','id':info,'relationships':r}})
    L={x['attributes']['locale']:x['id'] for x in api('GET','/v1/appInfos/%s/appInfoLocalizations'%info)[1]['data']}
    for l,t in tx.items():
        at={'name':t['name'],'subtitle':t['subtitle'],'privacyPolicyUrl':t['privacy']}
        if l in L: api('PATCH','/v1/appInfoLocalizations/'+L[l],{'data':{'type':'appInfoLocalizations','id':L[l],'attributes':at}})
        else: api('POST','/v1/appInfoLocalizations',{'data':{'type':'appInfoLocalizations','attributes':dict(at,locale=l),'relationships':{'appInfo':rel('appInfos',info)}}})
    ar=api('GET','/v1/appInfos/%s/ageRatingDeclaration'%info)[1]['data']; B='advertising gambling healthOrWellnessTopics lootBox messagingAndChat parentalControls ageAssurance unrestrictedWebAccess userGeneratedContent socialMedia sharedLocation socialMediaAgeRestricted datingAndRelationships'.split(); at={}
    for k in ar['attributes']:
        if k in B: at[k]=False
        elif k in('kidsAgeBand','gracRatingClassificationNumber','developerAgeRatingInfoUrl') or 'verride' in k: continue
        else: at[k]='NONE'
    if a in('forkfinch','repheron','quitwren'): at['healthOrWellnessTopics']=True
    if a=='quitwren': at['alcoholTobaccoOrDrugUseOrReferences']='FREQUENT_OR_INTENSE'; at['medicalOrTreatmentInformation']='INFREQUENT_OR_MILD'
    for n in range(8):
        s,e=api('PATCH','/v1/ageRatingDeclarations/'+ar['id'],{'data':{'type':'ageRatingDeclarations','id':ar['id'],'attributes':at}},ok=True)
        if s==200: break
        bad=[(x.get('detail',''),(x.get('source') or {}).get('pointer','')) for x in e.get('errors',[])]; ch=False
        for d,p in bad:
            k=p.split('/')[-1]
            if k not in at: k=next((z for z in at if "'"+z+"'" in d),None)
            if k: ch=True; at[k]={False:'NONE','NONE':False}.get(at[k],at[k]) if n<2 else at.pop(k)
        if not ch: raise RuntimeError('age '+str(bad)[:400])
    done.append('age '+str(s))
    v=api('GET','/v1/apps/%s/appStoreVersions?limit=1'%i)[1]['data'][0]['id']
    b=[x for x in api('GET','/v1/builds?filter[app]=%s&filter[processingState]=VALID&sort=-uploadedDate&limit=1'%i)[1]['data']]
    q={'data':{'type':'appStoreVersions','id':v,'attributes':{'versionString':'1.0.0','copyright':'2026 Norynta, Inc.','releaseType':'AFTER_APPROVAL'}}}
    if b: q['data']['relationships']={'build':rel('builds',b[0]['id'])}
    api('PATCH','/v1/appStoreVersions/'+v,q); done.append('build '+(b[0]['attributes']['version'] if b else 'MISSING'))
    L={x['attributes']['locale']:x['id'] for x in api('GET','/v1/appStoreVersions/%s/appStoreVersionLocalizations'%v)[1]['data']}
    for l,t in tx.items():
        at={'description':t['description'],'keywords':t['keywords'],'supportUrl':'https://norynta.com/phone-apps/support/','marketingUrl':'https://norynta.com/'}
        if l in L: api('PATCH','/v1/appStoreVersionLocalizations/'+L[l],{'data':{'type':'appStoreVersionLocalizations','id':L[l],'attributes':at}})
        else: L[l]=api('POST','/v1/appStoreVersionLocalizations',{'data':{'type':'appStoreVersionLocalizations','attributes':dict(at,locale=l),'relationships':{'appStoreVersion':rel('appStoreVersions',v)}}})[1]['data']['id']
    d=K+'/'+a+('/screenshots/en-US' if a=='clipwren' else '')
    done.append('shots %d+%d'%(shots(L['en-US'],'APP_IPHONE_67',sorted(glob.glob(d+'/iphone-*.png'))),shots(L['en-US'],'APP_IPAD_PRO_3GEN_129',sorted(glob.glob(d+'/ipad-*.png')))))
    old=api('GET','/v1/appStoreVersions/b7d47c90-c410-477f-bacb-eef8a41f13a9/appStoreReviewDetail')[1]['data']['attributes']
    at={'contactFirstName':old['contactFirstName'],'contactLastName':old['contactLastName'],'contactPhone':old['contactPhone'],'contactEmail':'admin@norynta.com','demoAccountRequired':False,'notes':'No account or sign-in is needed. '+DO[a]+' What people enter stays on the phone.'}
    s,e=api('GET','/v1/appStoreVersions/%s/appStoreReviewDetail'%v,ok=True)
    if s==200 and e.get('data'): api('PATCH','/v1/appStoreReviewDetails/'+e['data']['id'],{'data':{'type':'appStoreReviewDetails','id':e['data']['id'],'attributes':at}})
    else: api('POST','/v1/appStoreReviewDetails',{'data':{'type':'appStoreReviewDetails','attributes':at,'relationships':{'appStoreVersion':rel('appStoreVersions',v)}}})
    api('PATCH','/v1/apps/'+i,{'data':{'type':'apps','id':i,'attributes':{'contentRightsDeclaration':'USES_THIRD_PARTY_CONTENT' if a in('cdl','forkfinch','recipes','clipwren') else 'DOES_NOT_USE_THIRD_PARTY_CONTENT'}}})
    pp=api('GET','/v1/apps/%s/appPricePoints?filter[territory]=USA&limit=5'%i)[1]['data']; free=[x for x in pp if float(x['attributes']['customerPrice'])==0][0]['id']
    api('POST','/v1/appPriceSchedules',{'data':{'type':'appPriceSchedules','relationships':{'app':rel('apps',i),'baseTerritory':rel('territories','USA'),'manualPrices':{'data':[{'type':'appPrices','id':'${p}'}]}}},'included':[{'type':'appPrices','id':'${p}','attributes':{'startDate':None},'relationships':{'appPricePoint':rel('appPricePoints',free)}}]}); done.append('free')
    s,e=api('GET','/v1/apps/%s/appAvailabilityV2'%i,ok=True)
    if s!=200:
        te=[x['id'] for x in api('GET','/v1/territories?limit=200')[1]['data']]
        api('POST','/v2/appAvailabilities',{'data':{'type':'appAvailabilities','attributes':{'availableInNewTerritories':True},'relationships':{'app':rel('apps',i),'territoryAvailabilities':{'data':[{'type':'territoryAvailabilities','id':'${%s}'%x} for x in te]}}},'included':[{'type':'territoryAvailabilities','id':'${%s}'%x,'attributes':{'available':x!='CHN','preOrderEnabled':False},'relationships':{'territory':rel('territories',x)}} for x in te]}); done.append('%d countries'%(len(te)-1))
    return ', '.join(done)
for a in sys.argv[1:]:
    try: print(a,'ok',one(a),flush=True)
    except Exception as e: print(a,'STOP',str(e)[:900],flush=True)
