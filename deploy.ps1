<#
  把 XM-DMW 的 GitHub 主页（My Portfolio：纸白/蓝文件夹 + 今日小签）推到 https://github.com/XM-DMW/XM-DMW

  首次使用前（只需要做一次）：
    1) 浏览器打开 https://github.com/XM-DMW ，确认已登录（账号 XM-DMW 已存在）
    2) 新建仓库：名字填 XM-DMW，选 Public，不要勾 "Add a README file"
    3) 在本目录打开 PowerShell 运行：
         .\deploy.ps1
       GCM 会弹出浏览器窗口让你登录一次，登录完自动推送。
    4) 也可以给一个细粒度 PAT（只有该仓库的 Contents 读写权限）：
         .\deploy.ps1 -Token <你的PAT>

  推送后到 Actions 看 "Generate Snake" 跑完，贡献小蛇就会出现。
#>
param(
    [string]$Token = "",
    [string]$Message = "profile: My Portfolio (XM-DMW)"
)
$ErrorActionPreference = 'Stop'
$repo  = $PSScriptRoot
$user  = 'XM-DMW'
$name  = "$user/$user"

Push-Location $repo
try {
    if (-not (Test-Path (Join-Path $repo '.git'))) {
        git init -b main
        git config user.name  $user
        git config user.email "$user@users.noreply.github.com"
        git remote add origin "https://github.com/$name.git"
    }

    if (-not (git remote get-url origin 2>$null)) {
        git remote add origin "https://github.com/$name.git"
    }

    git add -A
    $pending = git status --porcelain
    if ($pending) { git commit -m $Message } else { Write-Host '没有需要提交的改动。' }

    if ($Token) {
        $h = @{ Authorization = "Bearer $Token"; Accept = 'application/vnd.github+json'; 'User-Agent' = "$user-profile" }
        $exists = $true
        try { Invoke-RestMethod -Uri "https://api.github.com/repos/$name" -Headers $h -TimeoutSec 20 | Out-Null }
        catch { $exists = $false }
        if (-not $exists) {
            Write-Host "仓库 $name 不存在，正在用 API 创建 Public 仓库…"
            $body = @{ name = $user; description = 'XM-DMW · My Portfolio'; private = $false; has_issues = $true; has_wiki = $false } | ConvertTo-Json
            Invoke-RestMethod -Method Post -Uri 'https://api.github.com/user/repos' -Headers $h -Body $body -ContentType 'application/json' -TimeoutSec 20 | Out-Null
        }
        git -c http.version=HTTP/1.1 -c http.extraheader="AUTHORIZATION: bearer $Token" push -u origin main
    } else {
        Write-Host '首次推送会用 Git Credential Manager 弹出浏览器登录（登录 XM-DMW）…'
        # 本机 Git/curl 走 HTTP/2 时偶尔会被 GitHub 直接断开（Empty reply from server），
        # 强制 HTTP/1.1 可以正常推送；只是传输层设置，不改变提交内容。
        git -c http.version=HTTP/1.1 push -u origin main
    }
    Write-Host ''
    Write-Host "完成：https://github.com/$user"
} finally {
    Pop-Location
}
