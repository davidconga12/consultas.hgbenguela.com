# Vez — Consultas Externas do Hospital Geral de Benguela

Senhas, triagem, chamada no painel da TV e consulta. Laravel (`backend/`) e React (`frontend/`), com tempo real por Reverb.
Nasceu do sistema da Maternidade, mas é independente: outra base de dados, outro domínio.

## Experimentar neste computador

Faça duplo clique em `iniciar.cmd` e abra http://localhost:5180. O painel da TV está em http://localhost:5180/painel.

Contas de demonstração (senha `demo1234`): `admin@demo.local`, `recepcao@demo.local`, `enfermagem@demo.local`, `medico@demo.local`.
Para voltar aos dados iniciais: `php artisan migrate:fresh --force` e `php artisan db:seed --class=DemoSeeder`, em `backend/`.

## Percurso de uma senha

`triagem → espera → chamado → consulta → concluido`

- Numeração por especialidade (`CAR-012`), recomeça todos os dias.
- Ordem da fila: cor de Manchester, depois atendimento prioritário, depois hora.
- Quem falta à chamada vai para o fim da sua prioridade; à 2.ª falta sai da fila. A recepção pode pô-lo de volta.
- Um consultório só chama as suas especialidades e um paciente de cada vez. Quem decide é o servidor (`TicketController::next`).
- A recepção não vê dados clínicos. O médico só abre fichas de quem chamou. O painel só recebe a senha e o nome abreviado.

## Vagas

Cada especialidade tem as vagas normais de segunda a domingo (Configurações). Um dia diferente muda-se em `/vagas`: menos vagas, dia extra ou fechado com motivo, que os pacientes vêem.
As senhas do balcão e da internet gastam as mesmas vagas; um encaminhamento interno não. Esgotadas, a recepção só dá senha extra se o confirmar, e fica registado.

## Fichas repetidas

O BI é gravado sempre da mesma forma e não se repete. Ao registar alguém com o mesmo nome e a mesma data de nascimento ou telefone, o sistema mostra a ficha que já existe. 

## Verificação do BI

O BI é confirmado na consulta pública de NIF da AGT (`app/Support/BiRegistry.php`): para uma pessoa, o NIF é o número do BI. Não há API oficial, por isso o programa preenche o formulário público; se o portal mudar ou estiver em baixo, ninguém fica sem senha.

- Na internet: BI inexistente ou de outra pessoa é recusado. Crianças sem registo passam.
- Sem resposta da AGT: a senha sai e a recepção vê "⚠ Vi o BI" para conferir o documento.
- Na recepção basta o número: se já há ficha, abre-se; se não, o nome é preenchido com o da AGT. A AGT só dá o nome.
- Na internet o paciente também não escreve o nome, só se a AGT não responder. Antes do código vê "João P. M.", para confirmar que é ele.
- "Ler cartão" lê o QR do BI com a câmara (só em HTTPS) e preenche também a data de nascimento e o sexo. Um leitor USB faz o mesmo no campo do BI ou da procura. O formato do QR não tem documentação oficial (`frontend/src/utils/bi.js`); um cartão verdadeiro confirmou que traz nome, número, naturalidade, nascimento, estado civil, emissão, validade e local de emissão. Se o BI estiver caducado, a recepção vê um aviso.
- Com `BI_API_KEY`, pergunta-se à API partilhada em `consultas.okulandisa.com`, em vez de ir directamente ao portal.
- Em `/testar-bi` a equipa experimenta um número ou um cartão sem criar ficha.
- Desliga-se com `AGT_BI_CHECK=false`.

## Senhas online

- O paciente abre `/senhas`, escolhe a especialidade e confirma o telemóvel com um código por SMS. Acompanha a vez em `/senha/{token}`, sem instalar nada. O talão impresso no balcão traz um QR para a mesma página.
- A senha fica `reservado` até o paciente chegar. Confirma-se com o QR da entrada (`/qr-entrada`, muda todos os dias) ou na recepção, em "Chegou". Guarda o lugar da hora a que foi tirada.
- Uma senha activa por telemóvel e por paciente. O BI é obrigatório (menos para crianças) e identifica a ficha: com outro telemóvel, o mesmo BI não tira segunda senha.
- Só uma parte das vagas do dia vai para a internet (por omissão 50%). Horário e percentagem em Configurações.
- SMS pela MaisSMS: `MAISSMS_API_KEY` no `.env` do servidor, com um máximo diário em `MAISSMS_DAILY_LIMIT`. Sem chave, no computador de desenvolvimento, nada é enviado e o código aparece no ecrã. Em produção, sem chave, as senhas online ficam fechadas.

## Consultas marcadas

- Em `/senhas` (até 30 dias antes, em Configurações), na Recepção ("Outro dia") ou pelo médico ao concluir ("Precisa de nova consulta"). Guarda a vaga do dia: balcão, internet e marcações contam nas mesmas vagas.
- A marcação não tem número (`marcado`). A senha tira-se no próprio dia: na página do paciente, com o QR da entrada ou na recepção, e é ela que conta para a ordem.
- Uma marcação activa por paciente e especialidade; até três por telemóvel.
- `/marcacoes`: ver por dia, mudar, anular. Avisa quando um dia com marcações fica sem consultas.
- `php artisan lembretes` manda o SMS da véspera. Às 10h e às 16h, se o servidor tiver no cron do utilizador do site: `* * * * * cd /pasta/backend && php artisan schedule:run`.

## Testes

Em `backend/`: `php artisan test`. Em `frontend/`: `npm run build` (precisa de `VITE_REVERB_APP_KEY`, igual a `REVERB_APP_KEY` do backend).

## Produção

`php artisan db:seed` cria especialidades de exemplo e o primeiro administrador, com senha aleatória mostrada uma única vez.

O site está no CloudPanel (utilizador `hgbenguela-consultas`, MySQL, atrás do Cloudflare). O nginx usa o modelo `deploy/nginx.conf`; o tempo real é o serviço `consultas-hgb-reverb`, na porta 8083. Para publicar uma versão nova, na pasta do site e com esse utilizador:

```
git pull --ff-only https://github.com/davidconga12/consultas.hgbenguela.com.git main
cd backend && composer install --no-dev -o && php artisan migrate --force && php artisan config:cache && php artisan route:cache
cd ../frontend && npm ci && VITE_REVERB_APP_KEY=$(grep ^REVERB_APP_KEY= ../backend/.env | cut -d= -f2) npm run build && rsync -a dist/ ../backend/public/
```

Se mudar código que o Reverb usa: `systemctl restart consultas-hgb-reverb` (root).

Nunca use o `DemoSeeder` em produção (o próprio recusa correr fora do ambiente local).

## Por fazer

1. SMS "está quase na sua vez" e hora de saída estimada com GPS
2. Quiosque nos tablets (tirar senha no hospital) e app do pessoal
