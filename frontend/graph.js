/**
 * Graph Rendering Engine
 */
const GraphEngine = (() => {
    let nodes = [], links = [], simulation, svg, zoom, gMain;
    
    const REL_COLORS = {
        'PREREQUISITE_FOR': '#BA7517',
        'PART_OF': '#534AB7',
        'NEXT_STEPS': '#1D9E75',
        'RELATED_TO': '#993C1D',
    };

    const init = (containerId, svgId) => {
        const area = document.getElementById(containerId);
        svg = d3.select(`#${svgId}`);
        svg.selectAll('*').remove();

        const W = area.clientWidth, H = area.clientHeight;
        svg.attr('viewBox', `0 0 ${W} ${H}`);

        const defs = svg.append('defs');
        Object.entries(REL_COLORS).forEach(([rel, color]) => {
            createMarker(defs, `arrow-${rel}`, color);
        });
        createMarker(defs, 'arrow-default', '#888780');

        zoom = d3.zoom()
            .scaleExtent([0.2, 3])
            .on('zoom', (e) => gMain.attr('transform', e.transform));
        
        svg.call(zoom);

        gMain = svg.append('g');
        gMain.append('g').attr('class', 'links');
        gMain.append('g').attr('class', 'nodes');
        gMain.append('g').attr('class', 'labels');

        simulation = d3.forceSimulation()
            .force('link', d3.forceLink().id(d => d.id).distance(130).strength(0.5))
            .force('charge', d3.forceManyBody().strength(-280))
            .force('center', d3.forceCenter(W / 2, H / 2))
            .force('collision', d3.forceCollide().radius(45))
            .on('tick', ticked);
    };

    const createMarker = (defs, id, color) => {
        defs.append('marker')
            .attr('id', id).attr('viewBox', '0 0 10 10')
            .attr('refX', 22).attr('refY', 5)
            .attr('markerWidth', 5).attr('markerHeight', 5)
            .attr('orient', 'auto')
            .append('path').attr('d', 'M2 1L8 5L2 9')
            .attr('fill', 'none').attr('stroke', color)
            .attr('stroke-width', 1.5).attr('stroke-linecap', 'round');
    };

    const ticked = () => {
        gMain.select('.links').selectAll('line')
            .attr('x1', d => d.source.x).attr('y1', d => d.source.y)
            .attr('x2', d => d.target.x).attr('y2', d => d.target.y);
        gMain.select('.nodes').selectAll('circle')
            .attr('cx', d => d.x).attr('cy', d => d.y);
        gMain.select('.labels').selectAll('text')
            .attr('x', d => d.x).attr('y', d => d.y + 30);
    };

    const update = (newNodes, newLinks, currentTopic) => {
        nodes = newNodes;
        links = newLinks;
        
        const tooltip = document.getElementById('tooltip');
        const nodeCard = document.getElementById('node-card');

        // Update Links
        gMain.select('.links').selectAll('line').data(links, d => d.id)
            .join('line')
            .attr('stroke', d => REL_COLORS[d.relationship] || '#888780')
            .attr('stroke-width', 1.5)
            .attr('stroke-opacity', 0.55)
            .attr('marker-end', d => `url(#arrow-${d.relationship in REL_COLORS ? d.relationship : 'default'})`);

        // Update Nodes
        gMain.select('.nodes').selectAll('circle').data(nodes, d => d.id)
            .join(
                enter => enter.append('circle')
                    .attr('r', 0)
                    .attr('fill', d => d.id === currentTopic ? '#534AB7' : '#EEEDFE')
                    .attr('stroke', d => d.id === currentTopic ? '#3C3489' : '#AFA9EC')
                    .style('cursor', 'pointer')
                    .on('mouseover', (e, d) => App.handleNodeHover(e, d, true))
                    .on('mousemove', App.handleTooltipMove)
                    .on('mouseout', (e, d) => App.handleNodeHover(e, d, false))
                    .call(d3.drag()
                        .on('start', dragStarted)
                        .on('drag', dragged)
                        .on('end', dragEnded))
                    .transition().duration(400).attr('r', d => d.id === currentTopic ? 18 : 14)
            );

        // Update Labels
        gMain.select('.labels').selectAll('text').data(nodes, d => d.id)
            .join('text')
            .text(d => d.id.length > 18 ? d.id.slice(0, 16) + '…' : d.id)
            .attr('text-anchor', 'middle')
            .attr('font-size', d => d.id === currentTopic ? '12' : '11')
            .attr('fill', '#62626b')
            .style('pointer-events', 'none');

        simulation.nodes(nodes);
        simulation.force('link').links(links);
        simulation.alpha(0.5).restart();
    };

    const dragStarted = (e, d) => {
        if (!e.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x; d.fy = d.y;
    };
    const dragged = (e, d) => { d.fx = e.x; d.fy = e.y; };
    const dragEnded = (e, d) => {
        if (!e.active) simulation.alphaTarget(0);
        d.fx = null; d.fy = null;
    };

    return { 
        init, update, 
        zoomIn: () => svg.transition().call(zoom.scaleBy, 1.4),
        zoomOut: () => svg.transition().call(zoom.scaleBy, 0.7),
        resetZoom: () => svg.transition().call(zoom.transform, d3.zoomIdentity),
        resize: (W, H) => {
            if (simulation) {
                simulation.force('center', d3.forceCenter(W / 2, H / 2)).alpha(0.1).restart();
            }
        }
    };
})();