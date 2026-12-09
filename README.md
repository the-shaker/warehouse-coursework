# Склад и логистика

Учебный прототип ведёт остатки одного склада и поддерживает цикл заказа от резервирования до доставки. Веб-панель обслуживает шлюз GraphQL. Остатки и заказы обрабатываются двумя отдельными сервисами.

## Запуск в Docker Compose

```sh
docker compose up --build --wait
```

Панель доступна на [127.0.0.1:8080](http://127.0.0.1:8080), GraphQL — по `POST /graphql`. Для другого порта задайте `WMS_PORT`. Если из сети сборки недоступен npm, на Linux можно задать `WMS_BUILD_NETWORK=host`.

## Проверки

С Node.js 24 выполнить `npm ci`, `npm run typecheck` и `npm test`. На запущенном стенде `npm run test:integration` проверяет конкуренцию, отмену, отгрузку, доставку и резервирование нескольких позиций. `npm run smoke` запускает короткую проверку последней единицы. Если изменён адрес стенда, передать его через `WMS_URL`.

## Kubernetes и Jenkins

С локальными `k3d` и `kubectl` создать кластер `kursach-wms`:

```sh
k3d cluster create kursach-wms --servers 1 --agents 0 --port '127.0.0.1:8080:30080@server:0'
```

Для ручного развёртывания выполнить `docker compose build`, присвоить образам `warehouse-coursework-gateway`, `warehouse-coursework-inventory` и `warehouse-coursework-fulfillment` теги вида `wms-gateway:local-dev` и запустить `sh scripts/deploy.sh local-dev`. Входящий порт 8080 выделяется одному стенду. При одновременном запуске Compose использовать отдельный `WMS_PORT`.

Задание Jenkins `warehouse-coursework` читает `Jenkinsfile` из ветки `main` в режиме **Pipeline script from SCM**. Для запуска через **Build with Parameters** оставьте `GIT_SOURCE` пустым. Чтобы проверить другую копию исходников, укажите её Git-адрес или локальный путь. [Репозиторий приложения](https://github.com/the-shaker/warehouse-coursework.git)

Исполнителю нужны Node.js 24, Git, Docker Compose, k3d, kubectl и контекст `k3d-kursach-wms`. Пайплайн проверяет код и временный Compose-стенд, затем импортирует образы с меткой коммита, развёртывает их и выполняет smoke-тест.
