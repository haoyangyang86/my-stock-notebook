// database.js
const sqlite3 = require('sqlite3').verbose();

// 这会创建一个名为 portfolio.db 的文件，如果它不存在的话
const db = new sqlite3.Database('/data/portfolio.db', (err) => {
    if (err) {
        console.error(err.message);
    }
    console.log('成功连接到 portfolio.db 数据库.');
});

// 创建 portfolio 表
db.serialize(() => {
    db.run(`
        CREATE TABLE IF NOT EXISTS portfolio (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL,
            ts_code TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            cost REAL NOT NULL,
            add_date TEXT NOT NULL
        )
    `, (err) => {
        if (err) {
            console.error("创建 'portfolio' 表失败:", err.message);
        } else {
            console.log("'portfolio' 表已成功创建或已存在.");
        }
    });
});

// 关闭数据库连接
db.close((err) => {
    if (err) {
        console.error(err.message);
    }
    console.log('数据库连接已关闭.');
});