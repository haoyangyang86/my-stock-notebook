// server.js
const express = require('express');
const axios = require('axios');
const sqlite3 = require('sqlite3').verbose();
require('dotenv').config();

const app = express();
const port = 3000;

// 1. 数据库连接
const db = new sqlite3.Database('/data/portfolio.db');

app.use(express.json());
app.use(express.static('public'));

// 2. Tushare 相关常量和辅助函数
const TUSHARE_API_URL = 'http://api.tushare.pro';
const TUSHARE_TOKEN = process.env.TUSHARE_TOKEN;

async function callTushare(api_name, params = {}, fields = '') {
    const response = await axios.post(TUSHARE_API_URL, {
        api_name,
        token: TUSHARE_TOKEN,
        params,
        fields,
    });
    return response.data;
}

function isTradingHours() {
    const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Shanghai" }));
    const dayOfWeek = now.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) return false;
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const currentTime = hours * 100 + minutes;
    const isMorningSession = (currentTime >= 930 && currentTime <= 1130);
    const isAfternoonSession = (currentTime >= 1300 && currentTime <= 1500);
    return isMorningSession || isAfternoonSession;
}

// 3. API 路由定义

// Tushare股价查询接口
app.post('/api/stock-info', async (req, res) => {
    const keyword = req.body.keyword;
    if (!keyword) {
        return res.status(400).json({ success: false, message: '查询关键词不能为空' });
    }
    try {
        let stockBasicData = await callTushare('stock_basic', { ts_code: `${keyword}.SH` });
        if (!stockBasicData.data || stockBasicData.data.items.length === 0) {
            stockBasicData = await callTushare('stock_basic', { ts_code: `${keyword}.SZ` });
        }
        if (!stockBasicData.data || stockBasicData.data.items.length === 0) {
            const allStocks = await callTushare('stock_basic', {}, 'ts_code,name');
            const foundStock = allStocks.data.items.find(item => item[1].includes(keyword) || item[0].startsWith(keyword));
            if (foundStock) {
                 stockBasicData.data = { ...allStocks.data, items: [foundStock] };
            }
        }
        if (!stockBasicData.data || stockBasicData.data.items.length === 0) {
            return res.json({ success: false, message: `找不到股票: ${keyword}` });
        }
        const stockInfo = stockBasicData.data.items[0];
        const ts_code = stockInfo[0];
        const name = stockInfo[1];

        const useRealtime = isTradingHours();
        let priceData, latestPrice, tradeDate;
        if (useRealtime) {
            priceData = await callTushare('realtime_quotes', { ts_code: ts_code }, 'ts_code,price,date,time');
            if (priceData.data && priceData.data.items.length > 0) {
                const priceInfo = priceData.data.items[0];
                latestPrice = priceInfo[1];
                tradeDate = `${priceInfo[2]} ${priceInfo[3]}`;
            }
        } else {
            priceData = await callTushare('daily', { ts_code: ts_code, limit: 1 }, 'ts_code,trade_date,close');
            if (priceData.data && priceData.data.items.length > 0) {
                const priceInfo = priceData.data.items[0];
                latestPrice = priceInfo[2];
                tradeDate = priceInfo[1];
            }
        }
        if (!latestPrice) {
            return res.json({ success: false, message: `获取 ${name} 的价格失败` });
        }
        res.json({ success: true, ts_code, name, price: latestPrice, date: tradeDate, source: useRealtime ? '实时' : '收盘' });
    } catch (error) {
        console.error('API 请求失败:', error);
        res.status(500).json({ success: false, message: '服务器内部错误' });
    }
});

// 获取所有持仓记录
app.get('/api/portfolio', (req, res) => {
    const sql = "SELECT * FROM portfolio ORDER BY add_date DESC, id DESC";
    db.all(sql, [], (err, rows) => {
        if (err) return res.status(500).json({ success: false, message: err.message });
        res.json({ success: true, data: rows });
    });
});

// 添加一条新的持仓记录
app.post('/api/portfolio', (req, res) => {
    const { username, ts_code, name, cost, add_date } = req.body;
    if (!username || !ts_code || !name || !cost || !add_date) {
        return res.status(400).json({ success: false, message: "缺少必要字段" });
    }
    const sql = `INSERT INTO portfolio (username, ts_code, name, cost, add_date) VALUES (?, ?, ?, ?, ?)`;
    db.run(sql, [username, ts_code, name, cost, add_date], function(err) {
        if (err) {
            if (err.message.includes('UNIQUE constraint failed')) {
                return res.status(409).json({ success: false, message: "该股票已在持仓中" });
            }
            return res.status(500).json({ success: false, message: err.message });
        }
        res.status(201).json({ success: true, id: this.lastID });
    });
});

// 删除一条持仓记录
app.delete('/api/portfolio/:id', (req, res) => {
    const id = req.params.id;
    const sql = "DELETE FROM portfolio WHERE id = ?";
    db.run(sql, id, function(err) {
        if (err) return res.status(500).json({ success: false, message: err.message });
        if (this.changes === 0) return res.status(404).json({ success: false, message: "未找到该记录" });
        res.json({ success: true, message: "删除成功" });
    });
});

// 4. 启动服务器 (必须在所有路由定义之后)
app.listen(port, () => {
    console.log(`服务器已启动，正在监听 http://localhost:${port}`);
});