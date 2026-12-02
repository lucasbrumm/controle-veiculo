# Controle de Veículo (protótipo)

App Android em React Native + Expo (SDK 58, TypeScript, Expo Router) para:

- cadastrar veículos (tipo, marca, modelo, ano, placa);
- informar o odômetro digitando **ou tirando foto do visor** (OCR no próprio aparelho com ML Kit, sempre com correção manual);
- (esqueleto) medir km pelo GPS em segundo plano;
- (esqueleto) avisar quando abastecer e quando trocar o óleo.

Tudo fica salvo no aparelho (SQLite). Não há servidor nem login.

## Como rodar

O OCR e o GPS em segundo plano usam módulos nativos, então **não funciona no Expo Go**. É preciso um *development build*.

```bash
npm install

# Opção A: build local (precisa do Android Studio/SDK e um celular com depuração USB ou emulador)
npx expo run:android

# Opção B: build na nuvem com EAS (sem Android Studio). Gera um APK para instalar no celular.
npx eas-cli@latest login
npx eas-cli@latest build --profile development --platform android
# instale o APK e depois, no PC:
npx expo start --dev-client
```

Depois de instalado, as mudanças no código JS recarregam na hora (só precisa rebuildar se adicionar módulo nativo ou mexer no `app.json`).

Verificações: `npx tsc --noEmit` e `npx expo lint`.

## Estrutura

```
src/
  app/                       telas (Expo Router: cada arquivo é uma rota)
    _layout.tsx              pilha de navegação; registra a tarefa de GPS e as notificações
    index.tsx                lista de veículos
    vehicle/new.tsx          cadastro -> já abre a tela do odômetro
    vehicle/[id]/index.tsx   detalhe: km atual, lembretes, GPS, histórico
    vehicle/[id]/odometer.tsx  informar odômetro (foto + OCR + correção manual)
    vehicle/[id]/edit.tsx    editar veículo
  db/database.ts             abre o SQLite e roda migrações (PRAGMA user_version)
  db/vehicles.ts             consultas: veículos, leituras, abastecimentos, trocas de óleo, trechos de GPS
  ocr/odometer-ocr.ts        ML Kit + heurística para achar o número do odômetro na foto
  tracking/location-task.ts  tarefa de GPS em segundo plano (esqueleto)
  reminders/reminders.ts     cálculo de óleo/combustível e notificações locais
  ui/                        componentes simples (cartão, campo, botão) e formulário do veículo
```

## Como as peças se encaixam

**Km atual** = última leitura do odômetro + km medidos pelo GPS *depois* dela. Cada nova leitura "zera" o erro do GPS.

**OCR do odômetro**: a foto é recortada pelo usuário (deixar só os números ajuda muito), o ML Kit lê o texto e o app escolhe o número mais provável: mais dígitos, texto maior e próximo (acima) da última leitura. Ignora números com decimal (geralmente o parcial/TRIP). Os outros números encontrados aparecem como opções para tocar, e o campo é sempre editável.

**Troca de óleo**: última troca registrada + intervalo do veículo (padrão 10.000 km). Avisa a 500 km do limite.

**Abastecimento**: capacidade do tanque × consumo médio = autonomia. Conta a partir do último "Abasteci (tanque cheio)". Avisa quando restam 20% da autonomia.

**GPS**: `expo-location` com `startLocationUpdatesAsync` + `expo-task-manager`, rodando como serviço em primeiro plano (notificação fixa, exigência do Android). Filtra pontos imprecisos, ruído parado e saltos impossíveis.

## Próximos passos sugeridos

1. Testar o OCR em vários painéis (digital, analógico, à noite) e ajustar a heurística em `src/ocr/odometer-ocr.ts`.
2. Tela de abastecimento com litros e valor, para calcular o consumo real em vez do informado.
3. Iniciar o GPS automaticamente ao conectar no Bluetooth do carro ou ao detectar movimento em velocidade de veículo.
4. Lembrete de óleo também por tempo (ex.: 6 ou 12 meses), não só por km.
5. Backup/exportação dos dados.

## Observações

- `@react-native-ml-kit/text-recognition` é uma biblioteca da comunidade (módulo nativo "antigo"). Se ela der problema no build com a Nova Arquitetura do React Native, a tela de odômetro mostra o erro e continua funcionando pela digitação manual. A alternativa seria trocar por outro módulo de OCR com ML Kit.
- O Android pode matar serviços em segundo plano em alguns fabricantes (Xiaomi, Samsung etc.). Pode ser necessário desativar a "otimização de bateria" para o app.
