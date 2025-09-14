// script.js (最终修正版 - 修复了 getElementById 的拼写错误)
document.addEventListener('DOMContentLoaded', () => {
    // 修正了这里的 ID，从 'stock--input' 改为 'stock-input'
    const stockInput = document.getElementById('stock-input'); 
    const searchBtn = document.getElementById('search-btn');
    const resultSection = document.getElementById('result-section');
    const resultStockName = document.getElementById('result-stock-name');
    const resultCurrentPrice = document.getElementById('result-current-price');
    const costPriceInput = document.getElementById('cost-price-input');
    const addBtn = document.getElementById('add-btn');
    const portfolioBody = document.getElementById('portfolio-body');
    const refreshAllBtn = document.getElementById('refresh-all-btn');

    let currentStockData = null;
    let username = '';

    // --- 用户身份识别 ---
    function initializeUser() {
        let storedUsername = localStorage.getItem('stockNotebookUsername');

        while (!storedUsername || storedUsername.trim() === '') {
            storedUsername = prompt("欢迎使用共享交易笔记！请输入您的昵称：");
            if (storedUsername === null) {
                storedUsername = '游客' + Math.floor(Math.random() * 1000);
                alert('您未输入昵称，将以"' + storedUsername + '"的身份继续。');
                break;
            }
            if (storedUsername.trim() === '') {
                alert('昵称不能为空，请重新输入！');
            }
        }

        localStorage.setItem('stockNotebookUsername', storedUsername.trim());
        username = storedUsername.trim();
        document.querySelector('header h1').textContent = `共享交易笔记 (用户: ${username})`;
    }

    // --- 主数据获取与渲染 ---
    async function fetchAndRenderPortfolio() {
        try {
            const response = await fetch('/api/portfolio');
            const result = await response.json();
            if (result.success) {
                renderPortfolio(result.data);
                updateAllPrices(result.data, false);
            }
        } catch (error) {
            console.error("获取持仓列表失败:", error);
        }
    }

    function renderPortfolio(portfolio) {
        portfolioBody.innerHTML = '';
        portfolio.forEach(stock => {
            const row = document.createElement('tr');
            row.setAttribute('data-id', stock.id);
            row.setAttribute('data-code', stock.ts_code);

            const gainLossPercent = stock.price ? ((stock.price - stock.cost) / stock.cost * 100).toFixed(2) : 'N/A';
            const gainLossClass = gainLossPercent > 0 ? 'profit' : (gainLossPercent < 0 ? 'loss' : '');
            const currentPriceText = stock.price ? `¥${Number(stock.price).toFixed(2)}` : '待刷新...';
            
            row.innerHTML = `
                <td>${stock.ts_code}</td>
                <td>${stock.name}</td>
                <td>${stock.username}</td>
                <td>${stock.add_date}</td>
                <td>¥${stock.cost.toFixed(2)}</td>
                <td class="current-price">${currentPriceText}</td>
                <td class="gain-loss ${gainLossClass}">${gainLossPercent === 'N/A' ? 'N/A' : gainLossPercent + '%'}</td>
                <td><button class="delete-btn">删除</button></td>
            `;

            const deleteBtn = row.querySelector('.delete-btn');
            if (stock.username !== username) {
                deleteBtn.disabled = true;
                deleteBtn.style.opacity = 0.5;
                deleteBtn.style.cursor = 'not-allowed';
            } else {
                deleteBtn.addEventListener('click', () => deleteStock(stock.id));
            }
            portfolioBody.appendChild(row);
        });
    }

    // --- 数据修改操作 (增/删) ---
    async function addStockToPortfolio() {
        const costPrice = parseFloat(costPriceInput.value);
        if (!currentStockData || isNaN(costPrice) || costPrice <= 0) {
            alert('请先查询有效股票并输入正确的建仓价！');
            return;
        }
        const newPosition = {
            username: username,
            ts_code: currentStockData.code,
            name: currentStockData.name,
            cost: costPrice,
            add_date: new Date().toLocaleDateString('zh-CN'),
        };
        try {
            const response = await fetch('/api/portfolio', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newPosition),
            });
            const result = await response.json();
            if (response.ok && result.success) {
                costPriceInput.value = '';
                stockInput.value = '';
                resultSection.classList.add('hidden');
                currentStockData = null;
                fetchAndRenderPortfolio();
            } else {
                alert(`添加失败: ${result.message}`);
            }
        } catch (error) {
            console.error("添加持仓失败:", error);
        }
    }

    async function deleteStock(id) {
        if (!confirm(`确定要删除这条记录吗？`)) return;
        try {
            const response = await fetch(`/api/portfolio/${id}`, { method: 'DELETE' });
            const result = await response.json();
            if (response.ok && result.success) {
                fetchAndRenderPortfolio();
            } else {
                alert(`删除失败: ${result.message}`);
            }
        } catch (error) {
            console.error("删除持仓失败:", error);
        }
    }

    // --- 价格刷新与股票查询 ---
    const searchStock = async () => {
        const keyword = stockInput.value.trim();
        if (!keyword) {
            alert('请输入股票代码或名称！');
            return;
        }
        resultSection.classList.add('hidden');
        currentStockData = null;
        try {
            const response = await fetch('/api/stock-info', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ keyword: keyword }),
            });
            const data = await response.json();
            if (data.success) {
                currentStockData = { code: data.ts_code, name: data.name, price: data.price };
                resultStockName.textContent = `${data.name} (${data.ts_code})`;
                resultCurrentPrice.textContent = `¥${data.price} (${data.source} @ ${data.date})`;
                resultSection.classList.remove('hidden');
            } else {
                alert(`查询失败: ${data.message}`);
            }
        } catch (error) {
            console.error('查询出错:', error);
        }
    };

    async function updateAllPrices(portfolio, isManual) {
        if (portfolio.length === 0) return;
        if (isManual) alert('正在刷新所有持仓价格...');
        for (const stock of portfolio) {
            try {
                const response = await fetch('/api/stock-info', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ keyword: stock.ts_code })
                });
                const data = await response.json();
                if (data.success) {
                    const row = portfolioBody.querySelector(`tr[data-id='${stock.id}']`);
                    if(row) {
                        const priceCell = row.querySelector('.current-price');
                        const gainLossCell = row.querySelector('.gain-loss');
                        priceCell.textContent = `¥${Number(data.price).toFixed(2)}`;
                        const gainLossPercent = ((data.price - stock.cost) / stock.cost * 100).toFixed(2);
                        gainLossCell.textContent = gainLossPercent + '%';
                        gainLossCell.className = 'gain-loss ' + (gainLossPercent > 0 ? 'profit' : (gainLossPercent < 0 ? 'loss' : ''));
                    }
                }
            } catch (error) {
                console.error(`刷新 ${stock.ts_code} 失败:`, error);
            }
        }
        if (isManual) alert('刷新完成！');
    }

    // --- 事件绑定和初始化 ---
    searchBtn.addEventListener('click', searchStock);
    stockInput.addEventListener('keyup', (event) => { if (event.key === 'Enter') searchStock(); });
    addBtn.addEventListener('click', addStockToPortfolio);
    refreshAllBtn.addEventListener('click', async () => {
        try {
            const response = await fetch('/api/portfolio');
            const result = await response.json();
            if (result.success) {
                updateAllPrices(result.data, true);
            }
        } catch (error) {
            console.error("刷新前获取持仓列表失败:", error);
        }
    });

    // 初始化
    initializeUser();
    fetchAndRenderPortfolio();
});