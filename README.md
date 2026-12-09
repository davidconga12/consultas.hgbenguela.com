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

## Senhas online

- O paciente abre `/senhas`, escolhe a especialidade e confirma o telemóvel com um código por SMS. Acompanha a vez em `/senha/{token}`, sem instalar nada. O talão impresso no balcão traz um QR para a mesma página.
- A senha fica `reservado` até o paciente chegar. Confirma-se com o QR da entrada (`/qr-entrada`, muda todos os dias) ou na recepção, em "Chegou". Guarda o lugar da hora a que foi tirada.
- Uma senha activa por telemóvel. Só uma parte das consultas do dia vai para a internet (por omissão 50%). Horário e percentagem em Configurações.
- SMS pela MaisSMS: `MAISSMS_API_KEY` no `.env` do servidor, com um máximo diário em `MAISSMS_DAILY_LIMIT`. Sem chave, no computador de desenvolvimento, nada é enviado e o código aparece no ecrã. Em produção, sem chave, as senhas online ficam fechadas.

## Testes

Em `backend/`: `php artisan test`. Em `frontend/`: `npm run build` (precisa de `VITE_REVERB_APP_KEY`, igual a `REVERB_APP_KEY` do backend).

## Produção

`php artisan db:seed` cria especialidades de exemplo e o primeiro administrador, com senha aleatória mostrada uma única vez.
Nunca use o `DemoSeeder` em produção (o próprio recusa correr fora do ambiente local).

## Por fazer

1. Agendamento
2. SMS "está quase na sua vez" e hora de saída estimada com GPS
3. Quiosque nos tablets (tirar senha no hospital) e app do pessoal
