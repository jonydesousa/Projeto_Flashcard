// Constantes para IndexedDB
const DB_NAME = 'CardDB';
const DB_VERSION = 1;
const OBJECT_STORE_NAME = 'cards';

let db;
let audioUrls = {}; 
let allCardsData = []; 
let currentReviewCards = []; 

/**
 * Inicializa o banco de dados IndexedDB.
 */
function initializeDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onerror = (event) => {
            console.error("Erro ao abrir IndexedDB:", event.target.error);
            reject(event.target.error);
        };

        request.onsuccess = (event) => {
            db = event.target.result;
            resolve(db);
        };

        request.onupgradeneeded = (event) => {
            db = event.target.result;
            db.createObjectStore(OBJECT_STORE_NAME, { keyPath: 'id' }); 
        };
    });
}

/**
 * Atualiza o status de um cartão existente no IndexedDB.
 */
function updateCardStatus(cardId, newStatus) {
    return new Promise((resolve, reject) => {
        if (!db) {
            return reject("Banco de dados não inicializado.");
        }

        const transaction = db.transaction([OBJECT_STORE_NAME], 'readwrite');
        const store = transaction.objectStore(OBJECT_STORE_NAME);
        
        const getRequest = store.get(cardId);
        
        getRequest.onsuccess = (event) => {
            const card = event.target.result;
            if (!card) {
                console.error(`Cartão ID ${cardId} não encontrado.`);
                return resolve(); 
            }
            
            card.status = newStatus;
            
            const putRequest = store.put(card);
            
            putRequest.onsuccess = () => {
                console.log(`Cartão ID ${cardId} atualizado para status: ${newStatus}`);
                resolve();
            };

            putRequest.onerror = (event) => {
                console.error("Erro ao atualizar cartão:", event.target.error);
                reject(event.target.error);
            };
        };
        
        getRequest.onerror = (event) => {
            console.error("Erro ao buscar cartão para atualização:", event.target.error);
            reject(event.target.error);
        };
    });
}

/**
 * Busca TODOS os cartões no IndexedDB e popula a variável global.
 */
function getAllCardsFromDB() {
    return new Promise((resolve, reject) => {
        if (!db) {
            return reject("Banco de dados não inicializado.");
        }
        
        const transaction = db.transaction([OBJECT_STORE_NAME], 'readonly');
        const store = transaction.objectStore(OBJECT_STORE_NAME);
        
        const request = store.getAll();

        request.onsuccess = (event) => {
            let cards = event.target.result;
            
            // Adiciona status 'Novo' se não existir em cartões antigos
            cards = cards.map(card => {
                if (!card.status) {
                    card.status = 'Novo'; 
                }
                return card;
            });
            
            allCardsData = cards.sort((a, b) => a.id - b.id);
            resolve(allCardsData); 
        };

        request.onerror = (event) => {
            console.error("Erro ao buscar todos os cartões:", event.target.error);
            reject(event.target.error);
        };
    });
}

/**
 * Determina a função de filtro a ser usada com base na URL da página.
 * NOVIDADE: O novo.html agora mostra APENAS cartões com status 'Novo'.
 */
function getCardFilterByPage() {
    const url = window.location.pathname;
    
    // Filtro para a página Fácil.html
    if (url.includes('F%C3%A1cil.html') || url.includes('Fácil.html')) {
        return (card) => card.status === 'Fácil';
    } 
    
    // Filtro para a página difícil.html
    if (url.includes('dif%C3%ADcil.html') || url.includes('difícil.html')) {
        return (card) => card.status === 'Difícil';
    } 
    
    // Filtro padrão para novo.html (Mostra APENAS 'Novo')
    return (card) => card.status === 'Novo'; 
}


/**
 * Cria um objeto HTML para o cartão com base nos dados.
 */
function createCardElement(cardData) {
    const cardDiv = document.createElement('div');
    cardDiv.classList.add('review-card');
    cardDiv.dataset.cardId = cardData.id;
    
    const formattedId = String(cardData.id).padStart(2, '0');
    
    // HTML para o ID e Status
    const cardStatus = cardData.status || 'Novo';
    const idHtml = `<p class="card-id">Id: ${formattedId} | Status: ${cardStatus}</p>`;
    
    // HTML para os textos (ESTRUTURA DE FLIP)
    let textBlocksHtml = '<div class="text-blocks">';
    const texts = [cardData.texto01, cardData.texto02, cardData.texto03];
    const backContent = 'CLIQUE PARA REVELAR';

    texts.forEach((text, index) => {
        if (text && text.trim() !== '') {
            textBlocksHtml += `
                <div class="flip-card" data-index="${index}"> 
                    <div class="flip-card-inner">
                        <div class="flip-card-back">
                            <div class="text-display">${backContent}</div>
                        </div>
                        <div class="flip-card-front">
                            <div class="text-display revealed">${text.trim()}</div>
                        </div>
                    </div>
                </div>
            `;
        }
    });
    textBlocksHtml += '</div>';

    // HTML para os áudios 
    const audios = [cardData.audio01, cardData.audio02, cardData.audio03];
    let audioControlsHtml = '<div class="audio-controls">';
    const currentCardUrls = []; 

    const svgIcon = `<svg class="icon-volume" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M3 10v4c0 .55.45 1 1 1h3l3.29 3.29c.63.63 1.71.18 1.71-.71V6.41c0-.89-1.08-1.34-1.71-.71L7 9H4c-.55 0-1 .45-1 1zm13.5 2c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 4.45v15.1a5.002 5.002 0 000-15.1z"/>
                    </svg>`;

    audios.forEach((audioBlob, index) => {
        if (audioBlob) {
            const audioUrl = URL.createObjectURL(audioBlob);
            currentCardUrls.push(audioUrl);
            audioControlsHtml += `<a href="#" class="audio-btn" data-card-id="${cardData.id}" data-audio-index="${index}">${svgIcon}</a>`;
        }
    });
    audioControlsHtml += '</div>';
    audioUrls[cardData.id] = currentCardUrls;

    // HTML do Menu Hambúrguer 
    const menuHtml = `
        <div class="card-actions">
            <button class="menu-toggle" data-card-id="${cardData.id}">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width="24" height="24">
                    <path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
                </svg>
            </button>
            <div class="dropdown-menu" id="dropdown-menu-${cardData.id}">
                <button class="btn-delete-menu" data-card-id="${cardData.id}">Excluir Cartão</button>
            </div>
        </div>
    `;
    
    // --- LÓGICA DE BOTÕES DE REVISÃO ---
    let reviewButtonsHtml = '';
    const url = window.location.pathname;
    const isEasyOrHardPage = url.includes('F%C3%A1cil.html') || url.includes('Fácil.html') || url.includes('dif%C3%ADcil.html') || url.includes('difícil.html');

    if (isEasyOrHardPage) {
        // Fácil.html e difícil.html: Apenas o botão Voltar para Principal/Novo
        reviewButtonsHtml = `
            <div class="review-buttons single-button">
                <button type="button" class="btn-primary btn-move-to-novo">
                    Voltar para Principal
                </button>
            </div>
        `;
    } else {
        // novo.html: Botões Fácil e Difícil
        reviewButtonsHtml = `
            <div class="review-buttons">
                <button type="button" class="btn-easy">Fácil</button>
                <button type="button" class="btn-hard">Difícil</button>
            </div>
        `;
    }
    
    // Montagem final do cartão
    cardDiv.innerHTML = `
        ${idHtml}
        ${menuHtml}
        ${textBlocksHtml}
        ${audioControlsHtml}
        <input type="text" placeholder="Escreve o que tem nos cartões" class="response-input">
        
        <button type="button" class="btn-confirm">Confirmar</button>

        ${reviewButtonsHtml}
    `;

    return cardDiv;
}

// --- FUNÇÕES DE CONTROLE DE REVISÃO (MANTIDAS) ---
function deleteCard(cardId) {
    if (!db) {
        alert("Erro: Banco de dados não inicializado.");
        return;
    }

    if (!confirm(`Tem certeza que deseja apagar o cartão ID ${String(cardId).padStart(2, '0')}?`)) {
        return;
    }

    const transaction = db.transaction([OBJECT_STORE_NAME], 'readwrite');
    const store = transaction.objectStore(OBJECT_STORE_NAME);
    
    const request = store.delete(cardId); 

    request.onsuccess = async () => {
        alert(`Cartão ID ${String(cardId).padStart(2, '0')} apagado com sucesso.`);
        
        const cardElement = document.querySelector(`.review-card[data-card-id="${cardId}"]`);
        if (cardElement) {
            cardElement.remove();
        }
        
        (audioUrls[cardId] || []).forEach(URL.revokeObjectURL);
        delete audioUrls[cardId];
        
        await getAllCardsFromDB(); 
        
        if (currentReviewCards.length > 0) {
            currentReviewCards = currentReviewCards.filter(c => c.id !== cardId);
            updateCounters(allCardsData.length, currentReviewCards.length);
            displayCards(currentReviewCards);
        } else {
            const cardFilter = getCardFilterByPage();
            const cardsToDisplay = allCardsData.filter(cardFilter);
            updateCounters(allCardsData.length, 0);
            displayCards(cardsToDisplay);
        }
    };

    request.onerror = (event) => {
        console.error("Erro ao apagar cartão:", event.target.error);
        alert('❌ Erro ao apagar o cartão.');
    };
}


function updateCounters(totalCount, reviewCount) {
    const totalCardsSpan = document.getElementById('totalCardsCount');
    const reviewCountDisplay = document.getElementById('reviewCountDisplay');
    
    if (totalCardsSpan) {
        totalCardsSpan.textContent = totalCount; 
    }
    if (reviewCountDisplay) {
        // Atualiza o label dinamicamente
        const url = window.location.pathname;
        let reviewLabel = 'Revisão (Novos)';
        if (url.includes('F%C3%A1cil.html') || url.includes('Fácil.html')) {
             reviewLabel = 'Revisão (Fáceis)';
        } else if (url.includes('dif%C3%ADcil.html') || url.includes('difícil.html')) {
             reviewLabel = 'Revisão (Difíceis)';
        }
        reviewCountDisplay.closest('.review-count').querySelector('.label').textContent = reviewLabel;
        
        reviewCountDisplay.textContent = reviewCount;
    }
}


function selectRandomCards(cards, count) {
    let shuffled = [...cards];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled.slice(0, count);
}


function toggleReviewControls(isReviewing) {
    const input = document.getElementById('reviewCountInput');
    const startBtn = document.getElementById('startReviewBtn');
    const exitBtn = document.getElementById('exitReviewBtn');
    
    if (isReviewing) {
        input.classList.add('hidden-control');
        startBtn.classList.add('hidden-control');
        exitBtn.classList.remove('hidden-control');
    } else {
        input.classList.remove('hidden-control');
        startBtn.classList.remove('hidden-control');
        exitBtn.classList.add('hidden-control');
    }
}


function displayCards(cardsToDisplay) {
    const cardList = document.getElementById('cardList');
    cardList.innerHTML = ''; 
    
    if (cardsToDisplay.length === 0) {
        const message = currentReviewCards.length > 0
            ? '<p style="text-align: center; color: var(--color-text-light);">Revisão concluída! Clique em "Sair da Revisão".</p>'
            : '<p style="text-align: center; color: var(--color-text-light);">Nenhum cartão para exibir nesta lista.</p>';
        cardList.innerHTML = message;
        return;
    }

    cardsToDisplay.forEach(cardData => {
        const cardElement = createCardElement(cardData);
        cardList.appendChild(cardElement);
    });
}


function startReviewSession() {
    const input = document.getElementById('reviewCountInput');
    let count = parseInt(input.value);

    const cardFilter = getCardFilterByPage();
    const availableCards = allCardsData.filter(cardFilter);

    if (isNaN(count) || count < 0 || count > 100) {
        alert("Por favor, insira um número entre 0 e 100 para a revisão.");
        input.value = availableCards.length > 0 ? 1 : 0; 
        return;
    }
    
    if (availableCards.length === 0) {
        alert("Não há cartões disponíveis nesta lista para iniciar a revisão.");
        updateCounters(allCardsData.length, 0);
        return;
    }
    
    count = Math.min(count, availableCards.length);
    currentReviewCards = selectRandomCards(availableCards, count);
    
    updateCounters(allCardsData.length, currentReviewCards.length);
    toggleReviewControls(true); 
    displayCards(currentReviewCards);
    
    alert(`Revisão iniciada com ${currentReviewCards.length} cartões aleatórios.`);
}


function exitReviewSession() {
    currentReviewCards = []; 
    
    const input = document.getElementById('reviewCountInput');
    input.value = '0';
    
    const cardFilter = getCardFilterByPage();
    const cardsToDisplay = allCardsData.filter(cardFilter);

    updateCounters(allCardsData.length, 0); 
    toggleReviewControls(false); 
    displayCards(cardsToDisplay); 
    
    alert("Revisão encerrada.");
}


async function loadAndDisplayAllCards() {
    try {
        await initializeDB();
        await getAllCardsFromDB(); 
        
        setupGlobalAudioPlayback();

        const cardFilter = getCardFilterByPage();
        const cardsToDisplay = allCardsData.filter(cardFilter);

        updateCounters(allCardsData.length, 0); 
        toggleReviewControls(false); 
        displayCards(cardsToDisplay); 

    } catch (e) {
        console.error("Falha na inicialização do DB:", e);
        document.getElementById('cardList').innerHTML = '<p style="text-align: center; color: red;">Erro ao carregar dados do cartão. Tente recarregar a página.</p>';
    }
}

// --- FUNÇÃO DE ÁUDIO GLOBAL ---
function setupGlobalAudioPlayback() {
    let audioPlayer = document.getElementById('globalAudioPlayer');
    if (!audioPlayer) {
        audioPlayer = document.createElement('audio');
        audioPlayer.id = 'globalAudioPlayer';
        audioPlayer.style.display = 'none';
        document.body.appendChild(audioPlayer);
    }
    
    document.getElementById('cardList').addEventListener('click', function(event) {
        if (event.target.closest('.audio-btn')) {
            event.preventDefault();
            const btn = event.target.closest('.audio-btn');
            const cardId = parseInt(btn.dataset.cardId);
            const audioIndex = parseInt(btn.dataset.audioIndex);
            
            const url = audioUrls[cardId] ? audioUrls[cardId][audioIndex] : null;

            if (url) {
                document.querySelectorAll('.audio-btn').forEach(b => b.classList.remove('playing'));
                audioPlayer.pause();
                audioPlayer.src = url;
                audioPlayer.play();
                btn.classList.add('playing');
                
                audioPlayer.onended = () => {
                    btn.classList.remove('playing');
                }
            }
        }
    });
}

// --- FUNÇÕES PARA CHECAGEM DE ACERTO/ERRO ---
function normalizeText(text) {
    if (!text) return '';
    return text.toLowerCase().trim().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, '');
}

function checkResponse(cardElement) {
    const input = cardElement.querySelector('.response-input');
    const confirmBtn = cardElement.querySelector('.btn-confirm');
    const cardId = parseInt(cardElement.dataset.cardId);
    
    const cardData = allCardsData.find(card => card.id === cardId);
    if (!cardData) return;

    const userAnswer = normalizeText(input.value);
    const rawTexts = [cardData.texto01, cardData.texto02, cardData.texto03];
    const cardTexts = rawTexts.map(normalizeText);

    let isCorrect = false;
    let correctIndex = -1;

    for (let i = 0; i < cardTexts.length; i++) {
        if (userAnswer === cardTexts[i] && userAnswer.length > 0) {
            isCorrect = true;
            correctIndex = i; 
            break;
        }
    }

    input.classList.remove('is-correct', 'is-error');
    confirmBtn.classList.remove('is-correct', 'is-error');

    if (isCorrect) {
        input.classList.add('is-correct');
        confirmBtn.classList.add('is-correct');
        
        const flipCardToFlip = cardElement.querySelector(`.flip-card[data-index="${correctIndex}"] .flip-card-inner`);
        
        if (flipCardToFlip) {
            flipCardToFlip.classList.add('flipped');
        }
        
    } else {
        input.classList.add('is-error');
        confirmBtn.classList.add('is-error');
    }
    
    setTimeout(() => {
        input.classList.remove('is-correct', 'is-error');
        confirmBtn.classList.remove('is-correct', 'is-error');
    }, 1500);
}


// --- EVENT LISTENERS E INICIALIZAÇÃO ---
document.addEventListener('DOMContentLoaded', async function() {
    await loadAndDisplayAllCards();
    
    const startReviewBtn = document.getElementById('startReviewBtn');
    if (startReviewBtn) {
        startReviewBtn.addEventListener('click', startReviewSession);
    }
    
    const exitReviewBtn = document.getElementById('exitReviewBtn');
    if (exitReviewBtn) {
        exitReviewBtn.addEventListener('click', exitReviewSession);
    }

    // Listener de cliques para ações dentro do cartão 
    document.getElementById('cardList').addEventListener('click', async function(event) {
        
        // Lógica para o botão Confirmar
        if (event.target.classList.contains('btn-confirm')) {
            event.preventDefault();
            const cardElement = event.target.closest('.review-card');
            if (cardElement) {
                checkResponse(cardElement); 
            }
            return; 
        }

        // Lógica do Flip Card
        const flipCard = event.target.closest('.flip-card');
        if (flipCard) {
            event.preventDefault();
            event.stopPropagation(); 
            
            const inner = flipCard.querySelector('.flip-card-inner');
            if (inner) {
                inner.classList.toggle('flipped');
            }
            return; 
        }
        
        // Lógica de Menu e Exclusão
        const menuToggle = event.target.closest('.menu-toggle');
        if (menuToggle) {
            event.preventDefault();
            const cardId = menuToggle.dataset.cardId;
            const dropdown = document.getElementById(`dropdown-menu-${cardId}`);
            if (dropdown) {
                document.querySelectorAll('.dropdown-menu').forEach(menu => {
                    if (menu.id !== `dropdown-menu-${cardId}`) {
                        menu.classList.remove('show');
                    }
                });
                dropdown.classList.toggle('show');
            }
            return;
        }
        
        if (event.target.classList.contains('btn-delete-menu')) {
            event.preventDefault();
            const cardId = parseInt(event.target.dataset.cardId);
            if (!isNaN(cardId)) {
                event.target.closest('.dropdown-menu').classList.remove('show');
                deleteCard(cardId);
                
            }
            return;
        }

        // LÓGICA DO BOTÃO "VOLTAR PARA PRINCIPAL" (FÁCIL.HTML E DIFÍCIL.HTML)
        if (event.target.classList.contains('btn-move-to-novo')) {
            event.preventDefault();
            const cardElement = event.target.closest('.review-card');
            const cardId = parseInt(cardElement.dataset.cardId);
            
            const newStatus = 'Novo'; 
            
            await updateCardStatus(cardId, newStatus);
            cardElement.remove();
            
            await getAllCardsFromDB();
            updateCounters(allCardsData.length, 0);

            alert(`Cartão ID ${cardId} movido para a lista principal (Status: ${newStatus}).`);
            return;
        }


        // Lógica dos botões Fácil/Difícil (APENAS para novo.html)
        const reviewButton = event.target.closest('.review-buttons button');
        if (reviewButton && !event.target.classList.contains('btn-move-to-novo')) {
            event.preventDefault();
            const buttonClass = reviewButton.classList.contains('btn-easy') ? 'btn-easy' : 'btn-hard';
            const cardElement = reviewButton.closest('.review-card');
            const cardId = parseInt(cardElement.dataset.cardId);
            
            // Define o novo status
            let newStatus = (buttonClass === 'btn-easy') ? 'Fácil' : 'Difícil';
            
            // 1. Atualiza o status no DB
            await updateCardStatus(cardId, newStatus);
            
            // 2. Remove o cartão visualmente da lista atual.
            cardElement.remove();
            
            // 3. Se estiver em modo de revisão, também remove da lista de revisão
            if (currentReviewCards.length > 0) {
                 currentReviewCards = currentReviewCards.filter(c => c.id !== cardId);
            }
            
            // 4. Recarrega os dados e atualiza contadores
            await getAllCardsFromDB();
            updateCounters(allCardsData.length, currentReviewCards.length);

            alert(`Status do Cartão ID ${cardId} alterado para ${newStatus}. O cartão foi movido da visualização atual.`);

            // Se for o último cartão da revisão, atualiza o display
             if (currentReviewCards.length === 0 && document.getElementById('exitReviewBtn').classList.contains('hidden-control') === false) {
                 displayCards([]); 
             }
             
             return;
        }
    });
    
    // Lógica para fechar menus ao clicar fora
    document.addEventListener('click', function(event) {
        if (!event.target.closest('.card-actions')) {
            document.querySelectorAll('.dropdown-menu').forEach(menu => {
                menu.classList.remove('show');
            });
        }
    });
    
    // Limpeza de Blobs ao sair da página
    window.addEventListener('beforeunload', () => {
        Object.values(audioUrls).flat().forEach(URL.revokeObjectURL);
    });
});
   