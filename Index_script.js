// Constantes para IndexedDB
const DB_NAME = 'CardDB';
const DB_VERSION = 1;
const OBJECT_STORE_NAME = 'cards';
const MAX_FILE_SIZE_MB = 5;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024; // 5MB em bytes

let db;

/**
 * Inicializa o banco de dados IndexedDB.
 */
function initializeDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onerror = (event) => {
            console.error("Erro ao abrir IndexedDB:", event.target.error);
            alert("Erro ao inicializar o banco de dados local. Os dados não serão salvos.");
            reject(event.target.error);
        };

        request.onsuccess = (event) => {
            db = event.target.result;
            console.log("IndexedDB aberto com sucesso.");
            resolve(db);
        };

        // Cria ou atualiza a estrutura do banco de dados (chamado apenas se a versão mudar)
        request.onupgradeneeded = (event) => {
            db = event.target.result;
            // KeyPath definido como 'id' sem autoIncrement para gerenciamento manual.
            const objectStore = db.createObjectStore(OBJECT_STORE_NAME, { keyPath: 'id' }); 
            // Cria índices se necessário (ex: para buscar por um campo)
            objectStore.createIndex('timestamp', 'timestamp', { unique: false });
            console.log("Object Store criado/atualizado.");
        };
    });
}

/**
 * BUSCA O PRÓXIMO ID DISPONÍVEL.
 * Encontra o menor ID positivo que não está sendo usado, preenchendo as lacunas.
 */
async function getNextAvailableId() {
    if (!db) {
        // Inicializa o DB se ainda não estiver pronto
        await initializeDB(); 
    }
    
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([OBJECT_STORE_NAME], 'readonly');
        const store = transaction.objectStore(OBJECT_STORE_NAME);
        
        const getAllKeysRequest = store.getAllKeys();
        
        getAllKeysRequest.onsuccess = (event) => {
            // Os IDs devem ser numéricos para a ordenação correta
            const existingIds = event.target.result.map(id => parseInt(id)).sort((a, b) => a - b);
            let nextId = 1;
            
            // Procura o primeiro "buraco" (gap) nos IDs
            for (const id of existingIds) {
                if (id !== nextId) {
                    resolve(nextId);
                    return;
                }
                nextId++;
            }
            
            // Se não houver buracos, retorna o próximo ID após o último
            resolve(nextId);
        };

        getAllKeysRequest.onerror = (event) => {
            console.error("Erro ao buscar chaves:", event.target.error);
            resolve(1); // Em caso de erro, assume ID 1
        };
    });
}

/**
 * Atualiza o display do ID do cartão.
 */
async function updateCardIdDisplay() {
    const nextId = await getNextAvailableId();
    const cardIdSpan = document.getElementById('currentCardId');
    if (cardIdSpan) {
        // Usa padStart para manter o formato "01", "02", etc.
        cardIdSpan.textContent = String(nextId).padStart(2, '0');
    }
}


/**
 * Salva os dados do cartão (texto e áudios como Blobs) no IndexedDB.
 * @param {Object} cardData - Objeto contendo texto e Blobs de áudio, DEVE incluir o 'id'.
 */
function saveCardToDB(cardData) {
    if (!db) {
        alert("Erro: Banco de dados não inicializado.");
        document.querySelector('.btn-primary').disabled = false;
        return;
    }

    const transaction = db.transaction([OBJECT_STORE_NAME], 'readwrite');
    const store = transaction.objectStore(OBJECT_STORE_NAME);

    // Usa store.put para inserir ou atualizar o registro com o ID fornecido
    const request = store.put(cardData); 

    request.onsuccess = async () => {
        const savedId = request.result; 
        alert(`✅ Cartão salvo com sucesso! ID: ${String(savedId).padStart(2, '0')}`);
        
        // Limpa o formulário e re-habilita o botão
        document.getElementById('cardForm').reset();
        document.querySelector('.btn-primary').disabled = false;
        
        // Atualiza o próximo ID no display
        await updateCardIdDisplay();
        
        // Limpa o status de áudio
        updateAudioStatusDisplay(); 
    };

    request.onerror = (event) => {
        console.error("Erro ao salvar cartão:", event.target.error);
        alert('❌ Erro ao salvar o cartão no banco de dados local.');
        document.querySelector('.btn-primary').disabled = false;
    };
}

/**
 * Lida com o envio do formulário, validação e coleta de dados.
 */
async function handleFormSubmit(event) {
    event.preventDefault();
    
    const submitButton = document.querySelector('.btn-primary');
    submitButton.disabled = true; // Desabilita o botão

    // 1. Coleta e Validação dos Textos
    const texto01 = document.getElementById('texto-01').value.trim();
    const texto02 = document.getElementById('texto-02').value.trim();
    const texto03 = document.getElementById('texto-03').value.trim();

    // 2. Coleta e Validação dos Áudios
    const files = [
        document.getElementById('audio-01-file').files[0],
        document.getElementById('audio-02-file').files[0],
        document.getElementById('audio-03-file').files[0]
    ];
    
    const audioAttached = files.some(file => file !== undefined && file !== null);

    if (texto01 === '' && texto02 === '' && texto03 === '' && !audioAttached) {
        alert('Preencha pelo menos um campo de texto OU adicione um áudio antes de salvar!');
        submitButton.disabled = false;
        return;
    }

    // Converte os arquivos para Blobs e verifica o tamanho
    const audioBlobs = [];
    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file) {
            if (file.size > MAX_FILE_SIZE_BYTES) {
                alert(`O arquivo de áudio ${i + 1} (${file.name}) excede o limite de ${MAX_FILE_SIZE_MB}MB. Por favor, escolha um arquivo menor.`);
                submitButton.disabled = false;
                return;
            }
            audioBlobs.push(file); 
        } else {
            audioBlobs.push(null);
        }
    }
    
    // OBTÉM O PRÓXIMO ID
    const nextId = await getNextAvailableId();

    // 3. Monta o Objeto de Dados para o DB
    const cardData = {
        id: nextId, // ID inserido
        texto01: texto01,
        audio01: audioBlobs[0],
        texto02: texto02,
        audio02: audioBlobs[1],
        texto03: texto03,
        audio03: audioBlobs[2],
        timestamp: new Date().toISOString() // Data de criação
    };

    // 4. Salva no IndexedDB
    saveCardToDB(cardData);
}

/**
 * Associa o clique do botão de áudio ao input file escondido.
 */
function setupAudioUpload() {
    const audioLinks = document.querySelectorAll('.btn-audio-link');
    audioLinks.forEach(link => {
        link.addEventListener('click', function(event) {
            event.preventDefault(); 
            const targetId = this.getAttribute('data-target');
            const fileInput = document.getElementById(targetId);
            
            if (fileInput) {
                fileInput.click();
            }
        });
    });

    // Atualiza o texto do botão ao selecionar um arquivo
    const fileInputs = document.querySelectorAll('.hidden-file-input');
    fileInputs.forEach(input => {
        input.addEventListener('change', function() {
            updateAudioStatusDisplay(this);
        });
    });
}

/**
 * Atualiza o texto do botão de áudio após a seleção de um arquivo.
 * @param {HTMLInputElement} changedInput - O input file que mudou (opcional).
 */
function updateAudioStatusDisplay(changedInput = null) {
    const inputs = changedInput ? [changedInput] : document.querySelectorAll('.hidden-file-input');
    
    inputs.forEach(input => {
        const file = input.files[0];
        const statusSpanId = input.id.replace('-file', '-status');
        const statusSpan = document.getElementById(statusSpanId);
        
        if (statusSpan) {
            if (file) {
                const sizeMB = (file.size / 1024 / 1024).toFixed(2);
                statusSpan.textContent = `MP3 Anexado: ${file.name} (${sizeMB} MB)`;
            } else {
                statusSpan.textContent = 'Adicionar áudio MP3';
            }
        }
    });
}


// --- INICIALIZAÇÃO ---
document.addEventListener('DOMContentLoaded', async function() {
    // 1. Inicializa o IndexedDB
    try {
        await initializeDB();
    } catch (e) {
        console.error("Falha na inicialização do DB, funcionalidades desativadas.");
        return;
    }
    
    // 2. Configura a manipulação do formulário para salvar
    const form = document.getElementById('cardForm');
    if (form) {
        form.addEventListener('submit', handleFormSubmit);
    }

    // 3. Configura o upload de áudio
    setupAudioUpload();

    // 4. Inicializa o status de áudio
    updateAudioStatusDisplay(); 
    
    // 5. ATUALIZA O ID INICIAL
    updateCardIdDisplay();
});