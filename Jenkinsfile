pipeline {
    agent any
    options {
        skipDefaultCheckout()
        disableConcurrentBuilds()
    }
    parameters {
        string(name: 'GIT_SOURCE', defaultValue: '', description: 'Необязательный путь или URL. Пустое поле использует Git-репозиторий задания.')
    }
    environment {
        WMS_PORT = '18086'
        COMPOSE_PROJECT_NAME = "warehouse-ci-${BUILD_NUMBER}"
    }
    stages {
        stage('Checkout') {
            steps {
                dir('source') {
                    deleteDir()
                    script {
                        if (params.GIT_SOURCE) {
                            sh 'git clone --no-local "$GIT_SOURCE" .'
                        } else {
                            checkout scm
                        }
                        env.IMAGE_TAG = sh(script: 'git rev-parse --short=12 HEAD', returnStdout: true).trim()
                    }
                }
            }
        }
        stage('Checks') {
            steps {
                dir('source') {
                    sh 'npm ci && npm run typecheck && npm test'
                    sh 'docker compose up --build --wait --wait-timeout 160'
                    sh 'WMS_URL=http://127.0.0.1:$WMS_PORT npm run test:integration'
                }
            }
        }
        stage('Build images') {
            steps {
                dir('source') {
                    sh '''
                        for service in gateway inventory fulfillment; do
                            docker tag "$COMPOSE_PROJECT_NAME-$service" "wms-$service:$IMAGE_TAG"
                        done
                    '''
                }
            }
        }
        stage('Deploy Kubernetes') {
            steps {
                dir('source') {
                    sh 'sh scripts/deploy.sh "$IMAGE_TAG"'
                }
            }
        }
        stage('Smoke test') {
            steps {
                dir('source') {
                    sh 'WMS_URL=http://127.0.0.1:8080 npm run smoke'
                }
            }
        }
    }
    post {
        cleanup {
            dir('source') {
                sh 'if [ -f compose.yaml ]; then docker compose down --volumes; fi'
            }
        }
    }
}
