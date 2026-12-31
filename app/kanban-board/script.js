// DOM Elements
const addBtns = document.querySelectorAll(".add-btn:not(.solid)");
const saveItemBtns = document.querySelectorAll(".solid");
const addItemContainers = document.querySelectorAll(".add-container");
const addItems = document.querySelectorAll(".add-item");
const exportBtn = document.getElementById("export-btn");
const importFile = document.getElementById("import-file");

// Item Lists
const listColumns = document.querySelectorAll(".drag-item-list");
const backlogListEl = document.getElementById("to-do-list");
const progressListEl = document.getElementById("doing-list");
const completeListEl = document.getElementById("done-list");
const onHoldListEl = document.getElementById("on-hold-list");

// Column Headers
const columnHeaders = document.querySelectorAll(".header h2");

// Items
let updatedOnLoad = false;

// Initialize Arrays
let backlogListArray = [];
let progressListArray = [];
let completeListArray = [];
let onHoldListArray = [];
let listArrays = [];

// Initialize Column Names
let columnNames = ["To Do", "Doing", "Done", "On Hold"];

// Drag Functionality
let draggedItem;
let dragging = false;


// Get saved data from localStorage
function getSavedColumns() {
    // Get items
    if (localStorage.getItem("backlogItems")) {
        backlogListArray = JSON.parse(localStorage.backlogItems);
        progressListArray = JSON.parse(localStorage.progressItems);
        completeListArray = JSON.parse(localStorage.completeItems);
        onHoldListArray = JSON.parse(localStorage.onHoldItems);
    } else {
        // Default items
        backlogListArray = ["Create a new task", "Plan the project"];
        progressListArray = ["Work in progress"];
        completeListArray = ["Completed task"];
        onHoldListArray = ["Waiting for review"];
    }
    
    // Get column names
    if (localStorage.getItem("columnNames")) {
        columnNames = JSON.parse(localStorage.columnNames);
    }
    
    // Update column headers
    columnHeaders.forEach((header, index) => {
        header.textContent = columnNames[index];
    });
}

// Save data to localStorage
function updateSavedColumns() {
    // Save items
    listArrays = [
        backlogListArray,
        progressListArray,
        completeListArray,
        onHoldListArray
    ];
    
    const arrayNames = ["backlog", "progress", "complete", "onHold"];
    arrayNames.forEach((arrayName, index) => {
        localStorage.setItem(`${arrayName}Items`, JSON.stringify(listArrays[index]));
    });
    
    // Save column names
    columnNames = Array.from(columnHeaders).map(header => header.textContent);
    localStorage.setItem("columnNames", JSON.stringify(columnNames));
    const total = listArrays.reduce((sum, items) => sum + items.length, 0);
    const done = completeListArray.length;
    const percent = total ? Math.round(100 * done / total) : 0;
    document.querySelector('.ring').style.setProperty('--value', percent + '%');
    document.getElementById('percent').textContent = percent + '%';
    document.getElementById('stage').textContent = columnNames[2] || 'Column 3';
    document.getElementById('total').textContent = done + ' of ' + total + ' tasks';
}

// Filter array to remove empty values
function filterArray(array) {
    return array.filter(item => item !== null && item.trim() !== "");
}

// Create DOM elements for each list item
function createItemEl(columnEl, column, item, index) {
    const listEl = document.createElement("li");
    listEl.className = 'drag-item';
    listEl.draggable = true;
    listEl.ondragstart = drag;
    listEl.ondragend = endDrag;
    const text = document.createElement('div');
    text.className = 'task';
    text.contentEditable = 'true';
    text.textContent = item;
    text.setAttribute('aria-label', 'Edit task');
    text.onblur = () => updateItem(index, column);
    const move = document.createElement('button');
    move.className = 'move';
    move.setAttribute('aria-label', 'Move ' + item);
    move.title = 'Move task';
    move.onclick = () => chooseColumn(listEl, column);
    listEl.append(text, move);
    columnEl.appendChild(listEl);
}

// Update the DOM
function updateDOM() {
    // Check localStorage once
    if (!updatedOnLoad) {
        getSavedColumns();
    }
    
    // Older exports can contain null slots left by deleted cards.
    [backlogListArray, progressListArray, completeListArray, onHoldListArray] =
        [backlogListArray, progressListArray, completeListArray, onHoldListArray].map(filterArray);
    // Update columns
    updateColumn(backlogListEl, 0, backlogListArray);
    updateColumn(progressListEl, 1, progressListArray);
    updateColumn(completeListEl, 2, completeListArray);
    updateColumn(onHoldListEl, 3, onHoldListArray);
    
    // Set updatedOnLoad to true and update localStorage
    updatedOnLoad = true;
    updateSavedColumns();
}

// Helper function to update a single column
function updateColumn(columnEl, columnIndex, columnArray) {
    columnEl.textContent = "";
    columnArray.forEach((item, index) => {
        createItemEl(columnEl, columnIndex, item, index);
    });
    columnHeaders[columnIndex].nextElementSibling.textContent = columnArray.length;
}

// Update item - delete if empty, or update array value
function updateItem(id, column) {
    const selectedArray = listArrays[column];
    const selectedColumn = listColumns[column].children;
    
    if (!dragging && selectedColumn[id]) {
        if (!selectedColumn[id].textContent.trim()) {
            selectedArray.splice(id, 1);
            updateDOM();
        } else {
            selectedArray[id] = selectedColumn[id].textContent;
            selectedColumn[id].lastElementChild.setAttribute("aria-label", "Move " + selectedArray[id]);
            updateSavedColumns();
        }
    }
}

// Add to column list and reset textbox
function addToColumn(column) {
    const itemText = addItems[column].textContent.trim();
    if (itemText) {
        const selectedArray = listArrays[column];
        selectedArray.push(itemText);
        addItems[column].textContent = "";
        updateDOM();
    }
}

// Show add item input box
function showInputBox(column) {
    addBtns[column].style.visibility = "hidden";
    saveItemBtns[column].style.display = "flex";
    addItemContainers[column].style.display = "flex";
    addItems[column].focus();
}

// Hide item input box
function hideInputBox(column) {
    addBtns[column].style.visibility = "visible";
    saveItemBtns[column].style.display = "none";
    addItemContainers[column].style.display = "none";
    addToColumn(column);
}

// Rebuild arrays to reflect drag and drop items
function rebuildArrays() {
    backlogListArray = Array.from(backlogListEl.children).map(item => item.textContent);
    progressListArray = Array.from(progressListEl.children).map(item => item.textContent);
    completeListArray = Array.from(completeListEl.children).map(item => item.textContent);
    onHoldListArray = Array.from(onHoldListEl.children).map(item => item.textContent);
    updateDOM();
}

// Export data to JSON file
function exportData() {
    const data = {
        columnNames: Array.from(columnHeaders).map(header => header.textContent),
        backlogItems: backlogListArray,
        progressItems: progressListArray,
        completeItems: completeListArray,
        onHoldItems: onHoldListArray
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kanban-board-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// Import data from JSON file
function importData(file) {
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = JSON.parse(e.target.result);
            
            if (Array.isArray(data.columnNames) && data.columnNames.length === 4 &&
                data.columnNames.every(name => typeof name === 'string') &&
                [data.backlogItems, data.progressItems, data.completeItems, data.onHoldItems]
                    .every(items => Array.isArray(items) && items.every(item => item === null || typeof item === 'string'))) {
                // Update column headers
                columnHeaders.forEach((header, index) => {
                    if (data.columnNames[index]) {
                        header.textContent = data.columnNames[index];
                    }
                });
                
                // Update arrays
                backlogListArray = data.backlogItems;
                progressListArray = data.progressItems;
                completeListArray = data.completeItems;
                onHoldListArray = data.onHoldItems;
                
                updateDOM();
                alert("Data imported successfully!");
            } else {
                alert("Invalid file format. Please import a valid Kanban Board export file.");
            }
        } catch (error) {
            console.error("Error parsing JSON:", error);
            alert("Error parsing the file. Please make sure it's a valid JSON file.");
        }
    };
    reader.readAsText(file);
}

// Drag and drop functions
const picker = document.querySelector('dialog');
function chooseColumn(card, source) {
    const choices = document.getElementById('destinations');
    choices.replaceChildren();
    columnHeaders.forEach((heading, i) => {
        if (i === source) return;
        const button = document.createElement('button');
        button.textContent = heading.textContent || 'Column ' + (i + 1);
        button.onclick = () => {
            picker.close();
            moveCard(card, i);
            listColumns[i].lastElementChild.querySelector('.move').focus();
        };
        choices.append(button);
    });
    picker.showModal();
}

function moveCard(card, i) {
    listColumns[i].appendChild(card);
    rebuildArrays();
    const moved = listColumns[i].lastElementChild;
    if (moved) moved.classList.add('arrived');
}

function dragEnter(column) {
    if (!dragging) return;
    listColumns.forEach((list, i) => list.classList.toggle('over', i === column));
}

function drag(e) {
    draggedItem = e.currentTarget;
    dragging = true;
    e.dataTransfer.setData('text/plain', draggedItem.textContent);
    e.dataTransfer.effectAllowed = 'move';
}

function endDrag() {
    listColumns.forEach(list => list.classList.remove('over'));
    dragging = false;
    draggedItem = null;
}

function allowDrop(e) {
    if (dragging) e.preventDefault();
}

function drop(e) {
    e.preventDefault();
    if (!draggedItem) return;
    const card = draggedItem;
    endDrag();
    moveCard(card, Array.from(listColumns).indexOf(e.currentTarget));
}

// Event Listeners
exportBtn.addEventListener("click", exportData);

importFile.addEventListener("change", (e) => {
    if (e.target.files.length) {
        importData(e.target.files[0]);
        e.target.value = ""; // Reset input
    }
});

// Make column headers editable and save on blur
columnHeaders.forEach((header, index) => {
    header.addEventListener("blur", () => {
        updateSavedColumns();
    });
});

// On Load
updateDOM();