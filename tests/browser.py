# Integração local Chrome + Go. Os dois servidores e o perfil são exclusivos do teste.
import base64
import json
import os
from pathlib import Path
import secrets
import socket
import sys
import subprocess
import tempfile
import threading
import time
import urllib.request
import urllib.error
import uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import websocket

ROOT = Path(__file__).resolve().parents[1]
CHROME = os.environ.get('CHROME_PATH', r'C:\Program Files\Google\Chrome\Application\chrome.exe')
OUTPUT = Path(tempfile.gettempdir()) / 'rui-browser-checks'
OUTPUT.mkdir(exist_ok=True)

class Static(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    test_api_port = 8080
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / 'app'), **kwargs)
    def log_message(self, *_):
        pass
    def do_GET(self):
        # Só o servidor de testes pode substituir a porta. O app distribuído
        # continua apontando exclusivamente para 8080.
        if self.test_api_port != 8080 and self.path.split('?')[0] == '/js/persistence/api.js':
            data = (ROOT / 'app/js/persistence/api.js').read_text(encoding='utf-8')
            data = data.replace("base = 'http://127.0.0.1:8080'", f"base = 'http://127.0.0.1:{self.test_api_port}'").encode()
            self.send_response(200)
            self.send_header('Content-Type', 'text/javascript')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        super().do_GET()

def wait_until(predicate, message, seconds=20):
    start = time.monotonic()
    while time.monotonic() - start < seconds:
        if predicate():
            return
        time.sleep(.12)
    raise AssertionError(message)

class Browser:
    def __init__(self, profile, url):
        self.errors = []
        self.process = subprocess.Popen([
            CHROME, '--headless=new', '--disable-sync', '--disable-background-networking',
            '--no-first-run', '--no-default-browser-check', '--disable-extensions',
            '--user-data-dir=' + str(profile), '--remote-debugging-port=0', url
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        port_file = profile / 'DevToolsActivePort'
        wait_until(port_file.exists, 'Chrome não iniciou')
        port = port_file.read_text().splitlines()[0]
        pages = json.load(urllib.request.urlopen('http://127.0.0.1:' + port + '/json/list'))
        endpoint = next(p['webSocketDebuggerUrl'] for p in pages if p['type'] == 'page')
        self.ws = websocket.create_connection(endpoint, suppress_origin=True, timeout=30)
        for method in ['Runtime.enable', 'Network.enable', 'Page.enable']:
            self.call(method)
        self.call('Browser.setDownloadBehavior', behavior='allow', downloadPath=str(profile))
        print(self.call('Browser.getVersion')['product'], flush=True)

    def call(self, method, **params):
        self.ws.send(json.dumps(dict(id=1, method=method, params=params)))
        while True:
            data = json.loads(self.ws.recv())
            if data.get('method') == 'Runtime.exceptionThrown':
                detail = data['params']['exceptionDetails']
                self.errors.append(detail.get('exception', {}).get('description', detail.get('text')))
            if data.get('id') == 1:
                if 'error' in data:
                    raise RuntimeError(data['error'])
                return data['result']

    def js(self, expression):
        result = self.call('Runtime.evaluate', expression=expression, returnByValue=True, awaitPromise=True)
        if 'exceptionDetails' in result:
            raise RuntimeError('Falha JavaScript: ' + str(result['exceptionDetails'].get('text')))
        return result['result'].get('value')

    def check(self, expression):
        assert self.js(expression), expression

    def wait(self, expression, message):
        try:
            wait_until(lambda: self.js(expression), message)
        except AssertionError:
            if self.errors: print('Erros JavaScript:', self.errors, flush=True)
            raise

    def viewport(self, w, h, theme):
        self.call('Emulation.setDeviceMetricsOverride', width=w, height=h, deviceScaleFactor=1, mobile=w < 1000)
        self.call('Emulation.setEmulatedMedia', features=[dict(name='prefers-color-scheme', value=theme)])
        time.sleep(.15)
        self.check('document.documentElement.scrollWidth<=innerWidth')
        self.check("""[...document.querySelectorAll('.panel,.hero,dialog[open]')].every(e=>e.scrollWidth<=e.clientWidth+1)""")

    def screenshot(self, name):
        time.sleep(.2)
        content = self.call('Page.captureScreenshot', format='png')['data']
        (OUTPUT / (name + '.png')).write_bytes(base64.b64decode(content))

    def close(self):
        try:
            self.call('Browser.close')
            self.process.wait(5)
        except Exception:
            self.process.terminate()

class Client:
    def __init__(self, base, secret=None, credentials=None, register=False):
        self.base = base
        if credentials:
            self.headers = {}
            session = self.request('/_dev/register' if register else '/_dev/login', 'POST', credentials)
            self.headers = {'Authorization': 'Bearer ' + session['bearer'], 'X-Device-Session': session['deviceSession']}
        else:
            self.headers = {'Authorization': 'Bearer ' + secret}
            self.headers['X-Device-Session'] = self.request('/_dev/session', 'POST')['deviceSession']
    def request(self, path, method='GET', body=None, headers=None):
        req = urllib.request.Request(self.base + path, method=method,
            data=None if body is None else json.dumps(body).encode(),
            headers={**self.headers, **(headers or {}), **({'Content-Type':'application/json'} if body is not None else {})})
        with urllib.request.urlopen(req, timeout=10) as response:
            data = response.read()
            return json.loads(data) if data else None
    def get(self, path):
        return self.request('/api/v1' + path)
    def write(self, path, method, version_path, body=None, headers=None):
        revision = self.get(version_path)['revision']
        return self.request('/api/v1' + path, method, body, {
            'X-Expected-Revision':revision, 'Idempotency-Key':str(uuid.uuid4()), **(headers or {})
        })

def workflow(b, base, profile, server):
    b.wait("document.readyState==='complete' && document.getElementById('welcomeView')?.hidden===false", 'Página inicial não abriu')
    b.js("""window.q=s=>document.querySelector(s); window.click=s=>q(s).click();
        window.field=(s,v)=>{q(s).value=v;q(s).dispatchEvent(new Event('change'))};
        window.confirm=()=>true; localStorage.setItem('meu-orcamento-v1','preservar-dado-legado-ficticio');
        window.submit=s=>q(s).requestSubmit();""")
    b.check("q('#authView').hidden && q('#accessPose').src.endsWith('Rui_pose_12.png') && q('main.wrap').hidden")
    for width,height,theme in [(320,650,'dark'),(390,844,'dark'),(768,1024,'light'),(1280,900,'dark')]:
        b.viewport(width,height,theme)
        if width in [390,1280]: b.screenshot(f'boas-vindas-{width}')
    b.js("click('#welcomeLogin')")
    b.wait("location.hash==='#login' && !q('#authView').hidden && q('#welcomeView').hidden",'Login não abriu pela página inicial')
    b.viewport(390,844,'dark')
    b.screenshot('integracao-acesso')
    b.js("click('#accessBack')")
    b.wait("!q('#welcomeView').hidden && q('#authView').hidden",'Volta ao início não funcionou')
    credentials = {'email':'teste-rui@example.invalid','password':secrets.token_urlsafe(18)}
    b.js("click('#welcomeSignup')")
    b.wait("location.hash==='#cadastro' && !q('#accessName').disabled",'Cadastro não abriu')
    b.js("field('#accessName','Pessoa fictícia');field('#accessEmail',"+json.dumps(credentials['email'])+
         ");field('#accessPassword',"+json.dumps(credentials['password'])+");field('#accessConfirm','diferente');submit('#accessForm')")
    b.check("q('#accessError').textContent.includes('coincidem') && !q('#accessPage').hidden")
    b.js("field('#accessConfirm',"+json.dumps(credentials['password'])+");submit('#accessForm')")
    b.wait("q('#accessPage').hidden && q('#monthname').textContent", 'Sessão não iniciou')
    client = Client(base, credentials=credentials)
    other = Client(base, credentials={'name':'Outra pessoa','email':'outra@example.invalid','password':secrets.token_urlsafe(18)},register=True)
    assert other.get('/export')['entries']==[]
    try:
        Client(base, credentials={'name':'Duplicado',**credentials},register=True)
        raise AssertionError('Cadastro duplicado aceito')
    except urllib.error.HTTPError as exc:
        assert exc.code==409
    try:
        Client(base, credentials={**credentials,'password':'senha-incorreta'})
        raise AssertionError('Senha incorreta aceita')
    except urllib.error.HTTPError as exc:
        assert exc.code==401
    b.js("""window.activityCount=0;window.trackFetch=window.fetch;window.fetch=(url,opts)=>{
        if(String(url).endsWith('/session/activity')) window.activityCount++;
        return trackFetch(url,opts);
    }""")
    b.check("!q('#copyMonth') && !q('#import') && localStorage.getItem('meu-orcamento-v1')==='preservar-dado-legado-ficticio'")
    month = b.js("q('#month').value")
    b.viewport(1280,900,'dark')
    # Clique real via DevTools deve renovar a sessão. Eventos sintéticos não renovam.
    point=b.js("(()=>{const r=q('#settings').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()")
    b.call('Input.dispatchMouseEvent',type='mousePressed',button='left',clickCount=1,**point)
    b.call('Input.dispatchMouseEvent',type='mouseReleased',button='left',clickCount=1,**point)
    b.wait("window.activityCount>0 && !q('#profileMenu').hidden",'Interação não registrou atividade')
    b.check("q('#accountName').textContent==='Pessoa fictícia' && q('#settings').getAttribute('aria-expanded')==='true'")
    b.viewport(320,650,'dark')
    b.check("q('#profileMenu').getBoundingClientRect().left>=0 && q('#profileMenu').getBoundingClientRect().right<=innerWidth")
    b.screenshot('perfil-mobile')
    b.call('Input.dispatchKeyEvent',type='keyDown',key='Escape',code='Escape',windowsVirtualKeyCode=27)
    b.check("q('#profileMenu').hidden && document.activeElement===q('#settings')")
    b.js("click('#settings');click('#openData')")
    b.check("q('#profileMenu').hidden && q('#dataDialog').open")
    b.js("click('#dataDialog .close')")
    b.viewport(1280,900,'dark')
    b.js("window.heroBorder=getComputedStyle(q('.hero')).borderColor")
    def check_hero(color, theme):
        b.viewport(320,650,theme)
        b.check(f"""(()=>{{
            const pattern=q('.hero-pattern'), art=pattern.getBoundingClientRect(), pose=q('#pose').getBoundingClientRect();
            return getComputedStyle(pattern).backgroundImage.includes('{color}')
                && art.width>0 && art.height>0 && pose.right<=art.left
                && getComputedStyle(q('.hero')).borderColor===heroBorder;
        }})()""")
    check_hero('lavanda_noturna','dark')
    def submit_dialog(form, dialog):
        b.js("submit(" + json.dumps(form) + ")")
        wait_until(lambda:not b.js("q(" + json.dumps(dialog) + ").open"), 'Formulário não confirmou: ' + form)
    def add(kind,name,amount,category,frequency='monthly'):
        b.js("click('[data-add=" + kind + "]');field('#name'," + json.dumps(name) +
             ");field('#amount'," + json.dumps(amount) + ");field('#entryCategory'," + json.dumps(category) +
             ");field('#frequency'," + json.dumps(frequency) + ")")
        submit_dialog('#entryForm','#entryDialog')
    b.js("click('[data-page=categories]');click('#newCategory');field('#categoryName','Categoria fictícia')")
    submit_dialog('#categoryForm','#categoryDialog')
    cat = next(c for c in client.get('/export')['categories'] if c['name']=='Categoria fictícia')
    b.js("click('[aria-label=\"Editar Categoria fictícia\"]');field('#categoryName','Categoria editada')")
    submit_dialog('#categoryForm','#categoryDialog')
    b.js("click('[data-page=plan]')")
    add('expense','Gasto recorrente','1500',cat['id'])
    check_hero('rubi_noturno','dark')
    b.screenshot('saldo-negativo-mobile')
    check_hero('rubi_noturno','light')
    b.viewport(1280,900,'dark')
    add('income','Receita fictícia','5000','salary')
    check_hero('turquesa_noturna','dark')
    b.viewport(1280,900,'dark')
    add('expense','Gasto pontual','200','home','once')
    entries = client.get('/export')['entries']
    recurring = next(e for e in entries if e['name']=='Gasto recorrente')
    one = next(e for e in entries if e['name']=='Gasto pontual')
    income = next(e for e in entries if e['name']=='Receita fictícia')
    assert client.get('/planning/'+month)['balance']==330000
    assert other.get('/export')['entries']==[]
    try:
        other.get('/entries/'+recurring['id'])
        raise AssertionError('Outra conta acessou lançamento')
    except urllib.error.HTTPError as exc:
        assert exc.code==404
    b.js("if(q('#incomeList .group-head').getAttribute('aria-expanded')==='false') click('#incomeList .group-head');click('#incomeList input');")
    wait_until(lambda:month in next(e for e in client.get('/export')['entries'] if e['id']==income['id']).get('receivedMonths',[]),'Recebimento não marcou')
    b.wait("q('#incomeList input')?.disabled===false",'Marcação não finalizou')
    b.js("click('#incomeList input')")
    wait_until(lambda:month not in next(e for e in client.get('/export')['entries'] if e['id']==income['id']).get('receivedMonths',[]),'Recebimento não desmarcou')
    b.wait("!q('[data-add=expense]').disabled",'Marcação não finalizou')
    b.js("if(!document.querySelector('#expenseList [data-entry=\""+recurring['id']+"\"]')?.getClientRects().length) Array.from(document.querySelectorAll('#expenseList .group-head')).find(e=>e.textContent.includes('Categoria editada')).click()")
    b.js("click('[data-entry=\""+recurring['id']+"\"]')")
    wait_until(lambda:month in next(e for e in client.get('/export')['entries'] if e['id']==recurring['id']).get('paidMonths',[]),'Pagamento não marcou')
    b.wait("!q('[data-add=expense]').disabled",'Pagamento não finalizou')
    b.js("click('[data-entry=\""+recurring['id']+"\"]')")
    wait_until(lambda:month not in next(e for e in client.get('/export')['entries'] if e['id']==recurring['id']).get('paidMonths',[]),'Pagamento não desmarcou')
    b.wait("!q('[data-add=expense]').disabled",'Pagamento não finalizou')
    b.js("q('[data-entry=\""+recurring['id']+"\"]').closest('.entry-row').querySelector('button').click();field('#amount','1600')")
    submit_dialog('#entryForm','#entryDialog')
    assert client.get('/planning/'+month)['expense']==180000
    b.js("click('#periodEdit');field('#from',q('#month').value+'-03');field('#to',q('#month').value+'-20')")
    submit_dialog('#periodForm','#periodDialog')
    assert client.get('/periods/'+month)['period']['from'].endswith('-03')
    b.js("click('#periodEdit');click('#resetPeriod')")
    b.wait("!q('#periodDialog').open",'Período não restaurou')
    assert client.get('/periods/'+month)['isDefault']
    b.js("click('[data-page=report]')")
    b.wait("q('#reportList').textContent.includes('Categoria editada')",'Relatório não carregou')
    for w,h in [(390,844),(768,1024),(1280,900)]:
        for theme in ['light','dark']:
            b.viewport(w,h,theme)
    b.screenshot('integracao-analise')
    year, number = map(int, month.split('-'))
    next_month = f'{year + (number == 12):04d}-{number % 12 + 1:02d}'
    b.js("click('[data-report-mode=range]');field('#reportTo'," + json.dumps(next_month) + ")")
    b.wait("q('#reportTotal').textContent.includes('3.400,00')",'Análise de intervalo não somou as recorrências')
    assert sum(item['amount'] for item in client.get('/analysis/expenses?from='+month+'&to='+next_month)['items'])==340000
    b.js("click('[data-page=categories]');click('[aria-label=\"Excluir Categoria editada\"]')")
    wait_until(lambda:next(c for c in client.get('/export')['categories'] if c['id']==cat['id'])['archived'],'Categoria não arquivou')
    b.wait("!q('#newCategory').disabled",'Arquivamento não finalizou')
    b.js("click('[data-page=plan]');click('[data-add=expense]');field('#name','Rascunho preservado');field('#amount','55')")
    client.write('/entries','POST','/write-context',{'name':'Concorrente','kind':'income','amount':100,'frequency':'once','start':month})
    b.js("submit('#entryForm')")
    b.wait("q('#entryError').textContent.includes('mudaram')",'Conflito não detectado')
    b.check("q('#entryDialog').open && q('#name').value==='Rascunho preservado' && q('#amount').value==='55'")
    b.js("submit('#entryForm')")
    b.wait("!q('#entryDialog').open",'Revisão explícita não concluiu')
    # Dois resultados perdidos após o Go receber exatamente a mesma escrita.
    b.js("""window.originalFetch=window.fetch;window.lost=0;window.fetch=async (url,opts)=>{
        const response=await originalFetch(url,opts);
        if(String(url).endsWith('/api/v1/entries') && opts?.method==='POST' && lost++<2)
            throw new TypeError('Resposta perdida no teste');
        return response;
    };click('[data-add=income]');field('#name','Idempotente');field('#amount','10');submit('#entryForm')""")
    b.wait("q('#entryDialog').open && !q('#entryDialog .retry-operation').hidden && !q('#entryDialog .retry-operation').disabled",'Operação pendente não apareceu')
    b.js("click('#entryDialog .retry-operation')")
    b.wait("!q('#entryDialog').open",'Repetição idempotente não concluiu')
    b.js("window.fetch=originalFetch")
    assert len([e for e in client.get('/export')['entries'] if e['name']=='Idempotente'])==1
    # Paginação e conflito reais no segundo dispositivo.
    page = client.get('/entries?limit=1')
    assert page['nextCursor']
    # Exercita o cliente paginado da aplicação contra várias páginas reais.
    paged_count=b.js("(async()=>{const {createDevelopmentApi}=await import('./js/persistence/api.js');"
        "const api=createDevelopmentApi("+json.dumps(client.base)+");await api.login("+json.dumps(credentials)+");"
        "try{return (await api.list('/api/v1/entries?limit=1')).items.length}finally{api.clear()}})()")
    assert paged_count==len(client.get('/export')['entries'])
    client.write('/entries','POST','/write-context',{'name':'Sincronizado','kind':'income','amount':1000,'frequency':'once','start':month})
    try:
        client.get('/entries?limit=1&cursor='+urllib.parse.quote(page['nextCursor'],safe=''))
        raise AssertionError('Cursor antigo aceito')
    except urllib.error.HTTPError as exc:
        assert exc.code==409
    b.js("click('[data-add=expense]');field('#name','Edição aberta');window.dispatchEvent(new Event('focus'))")
    b.wait("q('#incomeTotal').textContent.includes('5.021') || q('#incomeTotal').textContent.includes('5.021,')",'Sincronização não atualizou total')
    b.check("q('#entryDialog').open && q('#name').value==='Edição aberta'")
    b.js("click('#entryDialog .close')")
    # Aguarda o intervalo real de um minuto, sem disparar foco nem atividade.
    activity_count=b.js('activityCount')
    client.write('/entries','POST','/write-context',{'name':'Verificação periódica','kind':'income','amount':100,'frequency':'once','start':month})
    print('Aguardando a verificação periódica real (até 65 s)',flush=True)
    wait_until(lambda:b.js("q('#incomeTotal').textContent.includes('5.022')"),'Verificação periódica não atualizou',seconds=65)
    assert b.js('activityCount')==activity_count
    # Excluir ocorrência e série separadamente.
    b.js("Array.from(document.querySelectorAll('#expenseList .group-head')).find(e=>e.textContent.includes('Categoria editada')).click()")
    b.js("q('[data-entry=\""+recurring['id']+"\"]').closest('.entry-row').querySelector('button').click();click('#deleteEntry')")
    b.wait("!q('#entryDialog').open",'Ocorrência não excluída')
    assert month in next(e for e in client.get('/export')['entries'] if e['id']==recurring['id'])['excludedMonths']
    b.js("click('#next');Array.from(document.querySelectorAll('#expenseList .group-head')).find(e=>e.textContent.includes('Categoria editada')).click();q('[data-entry=\""+recurring['id']+"\"]').closest('.entry-row').querySelector('button').click();click('#deleteSeries')")
    b.wait("!q('#entryDialog').open",'Série não excluída')
    assert not any(e['id']==recurring['id'] for e in client.get('/export')['entries'])
    b.js("click('#today');Array.from(document.querySelectorAll('#expenseList .group-head')).find(e=>e.textContent.includes('Casa')).click();q('[data-entry=\""+one['id']+"\"]').closest('.entry-row').querySelector('button').click();click('#deleteEntry')")
    b.wait("!q('#entryDialog').open",'Pontual não excluído')
    assert not any(e['id']==one['id'] for e in client.get('/export')['entries'])
    b.js("click('#settings');click('#openData');click('#export')")
    wait_until(lambda:bool(list(profile.glob('meu-orcamento-*.json'))),'Exportação não baixou')
    assert json.loads(next(profile.glob('meu-orcamento-*.json')).read_text(encoding='utf-8'))['version']==1
    b.js("click('#dataDialog .close');click('#settings');click('#logout')")
    b.wait("!q('#welcomeView').hidden && !q('#incomeTotal').textContent",'Logout não limpou dados')
    b.js("click('#welcomeLogin')")
    b.wait("!q('#authView').hidden && location.hash==='#login'",'Login após logout não abriu')
    b.js("field('#accessEmail',"+json.dumps(credentials['email'])+");field('#accessPassword','senha-incorreta');submit('#accessForm')")
    b.wait("q('#accessError').textContent.includes('inválidos') && !q('#accessSubmit').disabled",'Senha incorreta não foi rejeitada na tela')
    b.js("field('#accessEmail',"+json.dumps(credentials['email'])+");field('#accessPassword'," + json.dumps(credentials['password']) + ");submit('#accessForm')")
    b.wait("q('#accessPage').hidden && q('#incomeTotal').textContent",'Reconexão não iniciou')
    b.wait("!!navigator.serviceWorker.controller",'PWA não assumiu controle')
    b.call('Network.emulateNetworkConditions', offline=True, latency=0, downloadThroughput=0, uploadThroughput=0)
    b.wait("!navigator.onLine && q('[data-add=income]').disabled",'Escrita offline não bloqueada')
    b.check("q('#incomeTotal').textContent.length>0")
    b.viewport(390,844,'dark')
    b.screenshot('integracao-offline')
    b.call('Network.emulateNetworkConditions', offline=False, latency=0, downloadThroughput=-1, uploadThroughput=-1)
    b.wait("navigator.onLine && !q('[data-add=income]').disabled",'Conexão não recuperou')
    # Desligar somente o processo Go de teste deixa navigator.onLine verdadeiro.
    b.js("window.savedTotal=q('#incomeTotal').textContent;click('[data-add=income]');field('#name','Servidor desligado');field('#amount','999');q('#toast').textContent=''")
    server.terminate()
    server.wait(5)
    b.check("navigator.onLine && q('#entryDialog').open")
    b.js("submit('#entryForm')")
    b.wait("q('#entryError').textContent.includes('indisponível') && q('#entryForm button[type=submit]').disabled",'Escrita com servidor parado não foi bloqueada')
    b.check("q('#entryDialog').open && q('#name').value==='Servidor desligado' && q('#incomeTotal').textContent===savedTotal && !q('#toast').textContent.includes('salvo')")
    b.js("click('#entryDialog .close')")
    print('Servidor Go desligado com navegador online: escrita recusada, rascunho e saldo preservados',flush=True)
    b.call('Network.emulateNetworkConditions', offline=True, latency=0, downloadThroughput=0, uploadThroughput=0)
    b.wait("!navigator.onLine && q('[data-add=income]').disabled",'Offline não bloqueou novamente')
    # Simula passagem de 20 minutos no cliente; o servidor possui testes com relógio controlado.
    b.js("window.realNow=Date.now;Date.now=()=>realNow()+21*60000")
    b.wait("!q('#welcomeView').hidden && !q('#incomeTotal').textContent",'Expiração não limpou dados')
    b.check("localStorage.getItem('meu-orcamento-v1')==='preservar-dado-legado-ficticio' && sessionStorage.length===0")
    b.call('Page.reload')
    b.wait("document.readyState==='complete' && document.getElementById('welcomeView')?.hidden===false",'Shell offline não recarregou')
    b.js("document.getElementById('welcomeLogin').click()")
    b.wait("!document.getElementById('authView').hidden",'Login offline não abriu')
    b.js("document.getElementById('accessPassword').value='segredo-ficticio-apenas-para-teste-offline';document.getElementById('accessForm').requestSubmit()")
    b.check("document.getElementById('accessError').textContent.includes('rede') && !document.getElementById('accessPage').hidden")
    assert not b.errors,b.errors
    print('Chrome + Go: sessão, financeiro, revisão, idempotência, sincronização, exportação, offline e PWA OK',flush=True)

def main():
    import urllib.parse
    api_port = 0 if '--isolated' in sys.argv else 8080
    with socket.socket() as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        try:
            sock.bind(('127.0.0.1',api_port))
        except OSError as exc:
            raise RuntimeError('A porta 8080 deve estar livre para o servidor isolado de teste.') from exc
        api_port = sock.getsockname()[1]
    Static.test_api_port = api_port
    with ThreadingHTTPServer(('127.0.0.1',0),Static) as front, tempfile.TemporaryDirectory(prefix='rui-integracao-',ignore_cleanup_errors=True) as directory:
        profile=Path(directory)
        secret=secrets.token_urlsafe(48)
        origin='http://127.0.0.1:'+str(front.server_port)
        base='http://127.0.0.1:'+str(api_port)
        binary=ROOT.parent/'Back'/'.cache'/'rui-dev-frontend-test.exe'
        env={**os.environ,'RUI_MODE':'development','RUI_LISTEN':'127.0.0.1:'+str(api_port),
             'RUI_ALLOW_INSECURE_DEV_AUTH':'INSECURE_SYNTHETIC_ONLY','RUI_DEV_CORS_ORIGIN':origin,'RUI_DEV_BEARER':secret}
        server=subprocess.Popen([str(binary)],cwd=ROOT.parent/'Back',env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        def ready():
            try:
                if server.poll() is not None:
                    raise RuntimeError('O servidor Go de teste encerrou antes de iniciar.')
                Client(base, secret)
                return True
            except OSError:
                return False
        threading.Thread(target=front.serve_forever,daemon=True).start()
        browser=None
        try:
            wait_until(ready,'Servidor Go não iniciou')
            browser=Browser(profile,origin+'/')
            workflow(browser,base,profile,server)
        finally:
            if browser: browser.close()
            server.terminate()
            server.wait(5)
            front.shutdown()

if __name__=='__main__':
    main()

