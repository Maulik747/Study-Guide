/**
 * Main Application Controller
 */
const App = (() => {
    let state = {
        nodes: [],
        links: [],
        currentTopic: '',
        wsActive: false
    };

    const init = () => {
        setupEventListeners();
        GraphEngine.init('graph-area', 'graph-svg');
    };

    const setupEventListeners = () => {
        document.getElementById('gen-btn').onclick = handleGenerate;
        document.getElementById('topic-input').onkeydown = (e) => e.key === 'Enter' && handleGenerate();
        
        document.getElementById('zoom-in').onclick = GraphEngine.zoomIn;
        document.getElementById('zoom-out').onclick = GraphEngine.zoomOut;
        document.getElementById('reset-zoom').onclick = GraphEngine.resetZoom;

        // Suggestions
        document.getElementById('suggestions-list').onclick = (e) => {
            if (e.target.classList.contains('suggest-btn')) {
                const topic = e.target.dataset.topic;
                document.getElementById('topic-input').value = topic;
                handleGenerate();
            }
        };

        window.onresize = () => {
            const area = document.getElementById('graph-area');
            GraphEngine.resize(area.clientWidth, area.clientHeight);
        };
    };

    const handleGenerate = () => {
        const topic = document.getElementById('topic-input').value.trim();
        if (!topic || state.wsActive) return;
        
        resetState(topic);
        startStream(topic);
    };

    const resetState = (topic) => {
        state.nodes = [];
        state.links = [];
        state.currentTopic = topic;
        
        document.getElementById('empty-state').style.display = 'none';
        document.getElementById('graph-controls').style.display = 'flex';
        document.getElementById('graph-legend').style.display = 'flex';
        document.getElementById('panel-topic').textContent = topic;
        document.getElementById('triples-list').innerHTML = '';
        document.getElementById('streaming-indicator').style.display = 'flex';
        document.getElementById('gen-btn').disabled = true;
    };

    const addTriple = (triple) => {
        const { source, relationship, target } = triple;
        let changed = false;

        [source, target].forEach(id => {
            if (!state.nodes.find(n => n.id === id)) {
                state.nodes.push({ id });
                changed = true;
            }
        });

        const linkId = `${source}--${relationship}--${target}`;
        if (!state.links.find(l => l.id === linkId)) {
            state.links.push({ id: linkId, source, target, relationship });
            changed = true;
        }

        if (changed) {
            GraphEngine.update(state.nodes, state.links, state.currentTopic);
            updateStats();
        }
        renderTripleInSidebar(triple);
    };

    const updateStats = () => {
        document.getElementById('node-count').textContent = state.nodes.length;
        document.getElementById('edge-count').textContent = state.links.length;
    };

    const renderTripleInSidebar = ({ source, relationship, target }) => {
        const list = document.getElementById('triples-list');
        const empty = list.querySelector('.empty-panel');
        if (empty) empty.remove();

        const item = document.createElement('div');
        item.className = 'triple-item';
        const relClass = `rel-${relationship}`;
        item.innerHTML = `
            <div class="triple-source">${source}</div>
            <div><span class="triple-rel ${relClass}">${relationship.replace(/_/g,' ')}</span></div>
            <div class="triple-target">→ ${target}</div>
        `;
        list.appendChild(item);
        list.scrollTop = list.scrollHeight;
    };

    // WebSocket / Simulation Logic
    const startStream = (topic) => {
        state.wsActive = true;
        // Logic for WebSocket would go here. 
        // For brevity, defaulting to the simulation provided in original code:
        simulateData(topic);
    };

    const simulateData = (topic) => {
        const demoTriples = [
            { source: 'Linear Algebra', relationship: 'PREREQUISITE_FOR', target: topic },
            { source: 'Statistics', relationship: 'PREREQUISITE_FOR', target: topic },
            { source: 'Calculus', relationship: 'PREREQUISITE_FOR', target: topic },
            { source: topic, relationship: 'PART_OF', target: 'Artificial Intelligence' },
            { source: 'Artificial Intelligence', relationship: 'NEXT_STEPS', target: 'Deep Learning' }
        ];

        let i = 0;
        const interval = setInterval(() => {
            if (i >= demoTriples.length) {
                clearInterval(interval);
                state.wsActive = false;
                document.getElementById('streaming-indicator').style.display = 'none';
                document.getElementById('gen-btn').disabled = false;
                return;
            }
            addTriple(demoTriples[i++]);
        }, 600);
    };

    // Public UI Helpers
    return {
        init,
        handleTooltipMove: (e) => {
            const tooltip = document.getElementById('tooltip');
            const rect = document.getElementById('graph-area').getBoundingClientRect();
            tooltip.style.left = (e.clientX - rect.left + 12) + 'px';
            tooltip.style.top = (e.clientY - rect.top - 28) + 'px';
        },
        handleNodeHover: (e, d, isIn) => {
            const tooltip = document.getElementById('tooltip');
            const nodeCard = document.getElementById('node-card');
            
            if (isIn) {
                tooltip.textContent = d.id;
                tooltip.classList.add('visible');
                nodeCard.classList.add('visible');
                document.getElementById('node-card-name').textContent = d.id;
                const count = state.links.filter(l => l.source.id === d.id || l.target.id === d.id).length;
                document.getElementById('node-card-connections').textContent = `${count} connections`;
            } else {
                tooltip.classList.remove('visible');
                nodeCard.classList.remove('visible');
            }
        }
    };
})();

// Boot App
document.addEventListener('DOMContentLoaded', App.init);