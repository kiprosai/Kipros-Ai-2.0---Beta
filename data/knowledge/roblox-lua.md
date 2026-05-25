# Roblox & Luau Complete Knowledge Base

## What is Roblox?
Roblox is a platform where users create and play games built with Roblox Studio and Luau (Roblox's optimized Lua).

## Script Types
- **Script** — Server-side. Use for DataStores, game logic, security.
- **LocalScript** — Client-side. Use for GUI, input, effects.
- **ModuleScript** — Reusable shared code. `return module`

## Core Services
```lua
local Players          = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local DataStoreService = game:GetService("DataStoreService")
local TweenService     = game:GetService("TweenService")
local RunService       = game:GetService("RunService")
local MarketplaceService = game:GetService("MarketplaceService")
local PathfindingService = game:GetService("PathfindingService")
local CollectionService = game:GetService("CollectionService")
local HttpService      = game:GetService("HttpService")
local UserInputService = game:GetService("UserInputService")
```

## Variables & Types
```lua
local number  = 42
local text    = "Hello Roblox"
local boolean = true
local tbl     = {1, 2, 3}
local nothing = nil
```

## Functions
```lua
local function greet(name)
    return "Hello, " .. name
end

-- Anonymous
local double = function(n) return n * 2 end

-- Method
function MyClass:method()
    print(self.Name)
end
```

## Loops
```lua
-- Numeric
for i = 1, 10 do print(i) end

-- ipairs (array)
for i, v in ipairs({"A","B","C"}) do print(i, v) end

-- pairs (dictionary)
for key, val in pairs({name="Kipros", age=1}) do print(key, val) end

-- while
while true do task.wait(1) end

-- repeat until
repeat task.wait(0.5) until condition == true
```

## RemoteEvents
```lua
-- SERVER: Create and listen
local re = Instance.new("RemoteEvent")
re.Name   = "MyEvent"
re.Parent = ReplicatedStorage

re.OnServerEvent:Connect(function(player, data)
    print(player.Name, data)
    re:FireClient(player, "Got it!")
    re:FireAllClients("Broadcast!")
end)

-- CLIENT: Fire and listen
local re = ReplicatedStorage:WaitForChild("MyEvent")
re:FireServer({ action = "buy", id = 1 })
re.OnClientEvent:Connect(function(data) print(data) end)
```

## DataStore (Save/Load)
```lua
local DS      = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local store   = DS:GetDataStore("PlayerData_v1")
local DEFAULT = { coins = 0, xp = 0, level = 1 }

local function loadData(player)
    local ok, data = pcall(function()
        return store:GetAsync(tostring(player.UserId))
    end)
    return (ok and data) or DEFAULT
end

local function saveData(player, data)
    pcall(function()
        store:SetAsync(tostring(player.UserId), data)
    end)
end

Players.PlayerAdded:Connect(function(p)
    local data = loadData(p)
    -- setup leaderstats here
end)

Players.PlayerRemoving:Connect(function(p)
    -- saveData(p, playerData[p])
end)

game:BindToClose(function()
    for _, p in Players:GetPlayers() do
        -- saveData(p, playerData[p])
    end
end)
```

## Leaderstats
```lua
Players.PlayerAdded:Connect(function(player)
    local ls     = Instance.new("Folder")
    ls.Name      = "leaderstats"
    ls.Parent    = player

    local coins  = Instance.new("IntValue")
    coins.Name   = "Coins"
    coins.Value  = 0
    coins.Parent = ls
end)
```

## TweenService
```lua
local TS   = game:GetService("TweenService")
local info = TweenInfo.new(1, Enum.EasingStyle.Quart, Enum.EasingDirection.Out)

TS:Create(part, info, {
    Position     = Vector3.new(0, 20, 0),
    Transparency = 0.5,
    Color        = Color3.fromRGB(255,0,0),
}):Play()
```

## CFrame & Vector3
```lua
part.CFrame = CFrame.new(0, 10, 0)
part.CFrame = CFrame.lookAt(origin, target)
part.CFrame *= CFrame.new(0, 0, -5)   -- move forward 5 studs
part.CFrame *= CFrame.Angles(0, math.rad(90), 0)

-- Teleport player
player.Character.HumanoidRootPart.CFrame = CFrame.new(0, 50, 0)
```

## Humanoid
```lua
local hum = character:WaitForChild("Humanoid")
hum.Health     = 100
hum.MaxHealth  = 100
hum.WalkSpeed  = 16
hum.JumpPower  = 50
hum:TakeDamage(25)

hum.Died:Connect(function() print("Player died") end)
```

## GUI
```lua
-- TextLabel
label.Text            = "Score: 100"
label.TextColor3      = Color3.fromRGB(255,255,255)
label.BackgroundColor3 = Color3.fromRGB(30,30,40)

-- Button
btn.MouseButton1Click:Connect(function()
    frame.Visible = not frame.Visible
end)

-- Create GUI in script
local sg    = Instance.new("ScreenGui")
sg.Parent   = player.PlayerGui
local frame = Instance.new("Frame")
frame.Size  = UDim2.new(0, 200, 0, 100)
frame.Parent = sg
Instance.new("UICorner", frame).CornerRadius = UDim.new(0, 12)
```

## ProximityPrompt
```lua
local pp = Instance.new("ProximityPrompt")
pp.ActionText  = "Collect"
pp.HoldDuration = 0
pp.Parent = workspace.GemPart

pp.Triggered:Connect(function(player)
    player.leaderstats.Coins.Value += 1
    pp.Parent:Destroy()
end)
```

## task Library (Modern)
```lua
task.wait(1)           -- non-blocking wait
task.spawn(fn)         -- run concurrently
task.delay(3, fn)      -- run after 3 seconds
task.defer(fn)         -- run next frame
```

## UserInputService
```lua
local UIS = game:GetService("UserInputService")

UIS.InputBegan:Connect(function(input, gp)
    if gp then return end
    if input.KeyCode == Enum.KeyCode.E then
        print("E pressed")
    end
end)

if UIS:IsKeyDown(Enum.KeyCode.LeftShift) then
    -- sprinting
end
```

## Debounce Pattern
```lua
local debounce = {}
part.Touched:Connect(function(hit)
    local player = game.Players:GetPlayerFromCharacter(hit.Parent)
    if not player or debounce[player] then return end
    debounce[player] = true
    -- do action
    task.wait(1)
    debounce[player] = nil
end)
```

## OOP (Object Oriented)
```lua
local Animal = {}
Animal.__index = Animal

function Animal.new(name, sound)
    return setmetatable({ Name = name, Sound = sound }, Animal)
end

function Animal:Speak()
    print(self.Name .. " says " .. self.Sound)
end

local dog = Animal.new("Dog", "Woof")
dog:Speak()
```

## Security Best Practices
- Never trust the client — validate on server
- Use pcall on all DataStore operations
- Rate-limit RemoteEvents with debounce
- Never put important logic in LocalScripts
- Validate player ownership before giving rewards
- Use HttpService:JSONEncode/Decode for data

## Common Patterns
```lua
-- Get local player (LocalScript only)
local player = game.Players.LocalPlayer
local character = player.Character or player.CharacterAdded:Wait()
local humanoid = character:WaitForChild("Humanoid")
local hrp      = character:WaitForChild("HumanoidRootPart")

-- WaitForChild (always use on client)
local re = ReplicatedStorage:WaitForChild("MyEvent", 10)
if not re then warn("Event not found!") return end

-- FindFirstChild (safe check)
local tool = character:FindFirstChild("Sword")
if tool then tool:Destroy() end
```
