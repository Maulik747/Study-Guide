let nodes = [], links = [], simulation, svgEl, zoomBehavior, gMain;
let currentTopic = '';
let wsActive = false;

const REL_COLORS = {
  'PREREQUISITE_FOR': '#BA7517',
  'PART_OF': '#534AB7',
  'NEXT_STEPS': '#1D9E75',
  'RELATED_TO': '#993C1D',
};
const REL_CLASS = {
  'PREREQUISITE_FOR': 'rel-PREREQUISITE_FOR',
  'PART_OF': 'rel-PART_OF',
  'NEXT_STEPS': 'rel-NEXT_STEPS',
  'RELATED_TO': 'rel-RELATED_TO',
};

function relColor(rel) { return REL_COLORS[rel] || '#888780'; }
function relClass(rel) { return REL_CLASS[rel] || 'rel-default'; }

function setTopic(t) {
  document.getElementById('topic-input').value = t;
}

function initGraph() {
  const area = document.getElementById('graph-area');
  svgEl = d3.select('#graph-svg');
  svgEl.selectAll('*').remove();

  const W = area.clientWidth, H = area.clientHeight;

  svgEl.attr('viewBox', `0 0 ${W} ${H}`);

  const defs = svgEl.append('defs');
  Object.entries(REL_COLORS).forEach(([rel, color]) => {
    defs.append('marker')
      .attr('id', 'arrow-' + rel)
      .attr('viewBox', '0 0 10 10')
      .attr('refX', 22).attr('refY', 5)
      .attr('markerWidth', 5).attr('markerHeight', 5)
      .attr('orient', 'auto')
      .append('path')
      .attr('d', 'M2 1L8 5L2 9')
      .attr('fill', 'none')
      .attr('stroke', color)
      .attr('stroke-width', 1.5)
      .attr('stroke-linecap', 'round')
      .attr('stroke-linejoin', 'round');
  });
  defs.append('marker')
    .attr('id', 'arrow-default')
    .attr('viewBox', '0 0 10 10')
    .attr('refX', 22).attr('refY', 5)
    .attr('markerWidth', 5).attr('markerHeight', 5)
    .attr('orient', 'auto')
    .append('path')
    .attr('d', 'M2 1L8 5L2 9')
    .attr('fill', 'none')
    .attr('stroke', '#888780')
    .attr('stroke-width', 1.5)
    .attr('stroke-linecap', 'round')
    .attr('stroke-linejoin', 'round');

  zoomBehavior = d3.zoom()
    .scaleExtent([0.2, 3])
    .on('zoom', (e) => { if (gMain) gMain.attr('transform', e.transform); });
  svgEl.call(zoomBehavior);

  gMain = svgEl.append('g').attr('class', 'main-group');
  gMain.append('g').attr('class', 'links');
  gMain.append('g').attr('class', 'nodes');
  gMain.append('g').attr('class', 'labels');

  simulation = d3.forceSimulation()
    .force('link', d3.forceLink().id(d => d.id).distance(130).strength(0.5))
    .force('charge', d3.forceManyBody().strength(-280))
    .force('center', d3.forceCenter(W / 2, H / 2))
    .force('collision', d3.forceCollide().radius(45))
    .on('tick', ticked);

  document.getElementById('zoom-in').onclick = () => svgEl.transition().duration(300).call(zoomBehavior.scaleBy, 1.4);
  document.getElementById('zoom-out').onclick = () => svgEl.transition().duration(300).call(zoomBehavior.scaleBy, 0.7);
  document.getElementById('reset-zoom').onclick = () => svgEl.transition().duration(400).call(zoomBehavior.transform, d3.zoomIdentity);
}

function ticked() {
  if (!gMain) return;
  gMain.select('.links').selectAll('line')
    .attr('x1', d => d.source.x).attr('y1', d => d.source.y)
    .attr('x2', d => d.target.x).attr('y2', d => d.target.y);

  gMain.select('.nodes').selectAll('circle')
    .attr('cx', d => d.x).attr('cy', d => d.y);

  gMain.select('.labels').selectAll('text')
    .attr('x', d => d.x).attr('y', d => d.y + 30);
}

function updateGraph() {
  if (!gMain) return;
  const tooltip = document.getElementById('tooltip');
  const nodeCard = document.getElementById('node-card');

  // Compute connection counts
  const connMap = {};
  links.forEach(l => {
    const sid = typeof l.source === 'object' ? l.source.id : l.source;
    const tid = typeof l.target === 'object' ? l.target.id : l.target;
    connMap[sid] = (connMap[sid] || 0) + 1;
    connMap[tid] = (connMap[tid] || 0) + 1;
  });

  // Links
  const linkSel = gMain.select('.links').selectAll('line').data(links, d => d.id);
  linkSel.join(
    enter => enter.append('line')
      .attr('stroke', d => relColor(d.relationship))
      .attr('stroke-width', 1.5)
      .attr('stroke-opacity', 0.55)
      .attr('marker-end', d => `url(#arrow-${d.relationship in REL_COLORS ? d.relationship : 'default'})`)
      .style('opacity', 0)
      .transition().duration(400).style('opacity', 1)
  );

  // Nodes
  const nodeSel = gMain.select('.nodes').selectAll('circle').data(nodes, d => d.id);
  nodeSel.join(
    enter => {
      const c = enter.append('circle')
        .attr('r', 0)
        .attr('fill', d => d.id === currentTopic ? '#534AB7' : '#EEEDFE')
        .attr('stroke', d => d.id === currentTopic ? '#3C3489' : '#AFA9EC')
        .attr('stroke-width', d => d.id === currentTopic ? 2 : 1)
        .style('cursor', 'pointer')
        .on('mouseover', function(e, d) {
          const conns = connMap[d.id] || 0;
          tooltip.textContent = d.id;
          tooltip.classList.add('visible');
          d3.select(this).transition().duration(150).attr('r', d.id === currentTopic ? 20 : 17);
          document.getElementById('node-card-name').textContent = d.id;
          document.getElementById('node-card-connections').textContent = `${conns} connection${conns !== 1 ? 's' : ''}`;
          nodeCard.classList.add('visible');
        })
        .on('mousemove', function(e) {
          const rect = document.getElementById('graph-area').getBoundingClientRect();
          tooltip.style.left = (e.clientX - rect.left + 12) + 'px';
          tooltip.style.top = (e.clientY - rect.top - 28) + 'px';
        })
        .on('mouseout', function(e, d) {
          tooltip.classList.remove('visible');
          d3.select(this).transition().duration(150).attr('r', d.id === currentTopic ? 18 : 14);
          nodeCard.classList.remove('visible');
        })
        .call(d3.drag()
          .on('start', (e, d) => { if (!e.active) simulation.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
          .on('drag', (e, d) => { d.fx = e.x; d.fy = e.y; })
          .on('end', (e, d) => { if (!e.active) simulation.alphaTarget(0); d.fx = null; d.fy = null; })
        );
      c.transition().duration(400).attr('r', d => d.id === currentTopic ? 18 : 14);
      return c;
    }
  );

  // Labels
  const labelSel = gMain.select('.labels').selectAll('text').data(nodes, d => d.id);
  labelSel.join(
    enter => enter.append('text')
      .text(d => d.id.length > 18 ? d.id.slice(0, 16) + '…' : d.id)
      .attr('text-anchor', 'middle')
      .attr('font-size', d => d.id === currentTopic ? '12' : '11')
      .attr('font-weight', d => d.id === currentTopic ? '600' : '400')
      .attr('fill', 'var(--color-text-secondary)')
      .attr('font-family', 'Syne, sans-serif')
      .attr('pointer-events', 'none')
      .style('opacity', 0)
      .transition().duration(400).style('opacity', 1)
  );

  simulation.nodes(nodes);
  simulation.force('link').links(links);
  simulation.alpha(0.5).restart();

  document.getElementById('node-count').textContent = nodes.length;
  document.getElementById('edge-count').textContent = links.length;
}

function addTriple(triple) {
  const { source, relationship, target } = triple;
  let changed = false;

  if (!nodes.find(n => n.id === source)) {
    nodes.push({ id: source });
    changed = true;
  }
  if (!nodes.find(n => n.id === target)) {
    nodes.push({ id: target });
    changed = true;
  }

  const linkId = `${source}--${relationship}--${target}`;
  if (!links.find(l => l.id === linkId)) {
    links.push({ id: linkId, source, target, relationship });
    changed = true;
  }

  if (changed) updateGraph();

  // Add to sidebar
  const list = document.getElementById('triples-list');
  const emptyEl = list.querySelector('.empty-panel');
  if (emptyEl) emptyEl.remove();

  const item = document.createElement('div');
  item.className = 'triple-item';
  item.innerHTML = `
    <div class="triple-source">${source}</div>
    <div><span class="triple-rel ${relClass(relationship)}">${relationship.replace(/_/g,' ')}</span></div>
    <div class="triple-target">→ ${target}</div>
  `;
  list.appendChild(item);
  list.scrollTop = list.scrollHeight;
}

function startStream(topic) {
  if (wsActive) return;
  nodes = []; links = [];
  currentTopic = topic;

  document.getElementById('empty-state').style.display = 'none';
  document.getElementById('graph-controls').style.display = 'flex';
  document.getElementById('graph-legend').style.display = 'flex';
  document.getElementById('panel-topic').textContent = topic;
  document.getElementById('triples-list').innerHTML = '';
  document.getElementById('streaming-indicator').style.display = 'flex';
  document.getElementById('cached-badge').style.display = 'none';
  document.getElementById('gen-btn').disabled = true;

  initGraph();
  updateGraph();

  const wsUrl = "ws://localhost:8000/api/v1/topics/generate/ws";
  let ws;

  try {
    ws = new WebSocket(wsUrl);
  } catch(e) {
    simulateStream(topic);
    return;
  }

  wsActive = true;
  ws.onopen = () => { ws.send(JSON.stringify({ topic })); };

  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.type === 'triple') {
      addTriple(msg.data);
    } else if (msg.type === 'done') {
      finishStream(msg.cached);
      ws.close();
    } else if (msg.type === 'error') {
      console.error('WS error:', msg.message);
      finishStream(false);
    }
  };

  ws.onerror = () => { simulateStream(topic); };
  ws.onclose = () => { wsActive = false; };
}

function finishStream(cached) {
  wsActive = false;
  document.getElementById('streaming-indicator').style.display = 'none';
  document.getElementById('gen-btn').disabled = false;
  if (cached) document.getElementById('cached-badge').style.display = 'block';
}

// Demo simulation when no backend
function simulateStream(topic) {
  wsActive = true;
  const demoTriples = [
    { source: 'Linear Algebra', relationship: 'PREREQUISITE_FOR', target: topic },
    { source: 'Statistics', relationship: 'PREREQUISITE_FOR', target: topic },
    { source: 'Calculus', relationship: 'PREREQUISITE_FOR', target: topic },
    { source: topic, relationship: 'PART_OF', target: 'Artificial Intelligence' },
    { source: 'Artificial Intelligence', relationship: 'NEXT_STEPS', target: 'Deep Learning' },
    { source: topic, relationship: 'RELATED_TO', target: 'Data Science' },
    { source: 'Data Science', relationship: 'RELATED_TO', target: 'Statistics' },
    { source: 'Deep Learning', relationship: 'NEXT_STEPS', target: 'Neural Networks' },
    { source: 'Python', relationship: 'PREREQUISITE_FOR', target: topic },
    { source: topic, relationship: 'RELATED_TO', target: 'Pattern Recognition' },
    { source: 'Neural Networks', relationship: 'PART_OF', target: 'Deep Learning' },
    { source: 'Probability', relationship: 'PREREQUISITE_FOR', target: 'Statistics' },
  ];

  let i = 0;
  const interval = setInterval(() => {
    if (i >= demoTriples.length) {
      clearInterval(interval);
      finishStream(false);
      return;
    }
    addTriple(demoTriples[i++]);
  }, 600);
}

// Init
document.getElementById('gen-btn').onclick = () => {
  const topic = document.getElementById('topic-input').value.trim();
  if (!topic || wsActive) return;
  startStream(topic);
};

document.getElementById('topic-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('gen-btn').click();
});

// Resize handler
window.addEventListener('resize', () => {
  if (nodes.length > 0) {
    const area = document.getElementById('graph-area');
    const W = area.clientWidth, H = area.clientHeight;
    svgEl.attr('viewBox', `0 0 ${W} ${H}`);
    if (simulation) {
      simulation.force('center', d3.forceCenter(W / 2, H / 2));
      simulation.alpha(0.1).restart();
    }
  }
});

initGraph();
